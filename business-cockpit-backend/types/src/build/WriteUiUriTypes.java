import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.ConnectException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;

/**
 * Writes {@code UiUriTypes.java} from {@code ui-uri-types.json} of the types library.
 *
 * <p>The user interface decides which values of {@code ui-uri-type} it understands. The types
 * library carries the list as {@code ui-uri-types.json}. This program reads that file from the npm
 * registry, never from the folder of the UI repository, and writes one Java constant per value.
 * The build starts it as a single source file, so it uses the JDK only.
 *
 * <p>Arguments: {@code --package=@acme/bc-types --version=0.1.0-SNAPSHOT
 * --registry=http://localhost:4873 --java-package=com.acme.cockpit.ui --target=<folder>}.
 */
public class WriteUiUriTypes {

    private static final Duration WAIT_FOR_THE_REGISTRY = Duration.ofSeconds(5);

    private static final String UI_REPOSITORY_FOLDER = "../business-cockpit-ui";

    public static void main(final String... args) throws IOException, InterruptedException {
        final var arguments = Arguments.parse(args);
        final var registry = new Registry(arguments.registry());
        try {
            final var packageDocument = registry.packageDocument(arguments.packageName());
            final var version = versionToTake(packageDocument, arguments.version())
                    .orElseThrow(() -> new TypesLibraryNotFound("it has no fitting version."));
            final var tarball = tarballOf(packageDocument, version);
            final var uiUriTypesJson = fileInTarball(registry.download(tarball), "package/ui-uri-types.json")
                    .orElseThrow(() -> new TypesLibraryNotFound(
                            "the package " + version + " carries no ui-uri-types.json."));
            final var javaFile = writeJavaFile(arguments, uiUriTypesJson);
            System.out.println("[write-ui-uri-types] took " + arguments.packageName() + " " + version
                    + " from " + arguments.registry() + ", wrote " + javaFile);
        } catch (TypesLibraryNotFound notFound) {
            System.err.println(wayOut(arguments, notFound.getMessage()));
            System.exit(1);
        }
    }

    /**
     * For a snapshot the dist-tag {@code snapshot} wins, as long as it names a snapshot of the same
     * X.Y.Z. Otherwise the highest X.Y.Z-SNAPSHOT.N counts. Any other version is taken exactly.
     */
    static Optional<String> versionToTake(final Map<String, Object> packageDocument, final String uiVersion) {
        final var publishedVersions = asMap(packageDocument.get("versions")).keySet();
        if (!uiVersion.endsWith("-SNAPSHOT")) {
            return publishedVersions.contains(uiVersion) ? Optional.of(uiVersion) : Optional.empty();
        }
        final var snapshotsOfThisVersion = Pattern.compile(Pattern.quote(uiVersion) + "\\.(\\d+)");
        final var taggedSnapshot = (String) asMap(packageDocument.get("dist-tags")).get("snapshot");
        if (taggedSnapshot != null
                && snapshotsOfThisVersion.matcher(taggedSnapshot).matches()
                && publishedVersions.contains(taggedSnapshot)) {
            return Optional.of(taggedSnapshot);
        }
        return publishedVersions.stream()
                .filter(version -> snapshotsOfThisVersion.matcher(version).matches())
                .max(Comparator.comparingLong(version -> snapshotCounterOf(snapshotsOfThisVersion, version)));
    }

    private static long snapshotCounterOf(final Pattern snapshotsOfThisVersion, final String version) {
        final Matcher matcher = snapshotsOfThisVersion.matcher(version);
        matcher.matches();
        return Long.parseLong(matcher.group(1));
    }

    private static String tarballOf(final Map<String, Object> packageDocument, final String version) {
        final var versionDocument = asMap(asMap(packageDocument.get("versions")).get(version));
        final var tarball = (String) asMap(versionDocument.get("dist")).get("tarball");
        if (tarball == null) {
            throw new TypesLibraryNotFound("the version " + version + " names no tarball.");
        }
        return tarball;
    }

    /** An npm tarball is a gzipped tar file. A tar file is a row of 512-byte blocks. */
    static Optional<String> fileInTarball(final byte[] gzippedTar, final String wantedName) throws IOException {
        final byte[] tar;
        try (var unzipped = new GZIPInputStream(new ByteArrayInputStream(gzippedTar))) {
            tar = unzipped.readAllBytes();
        }
        var offset = 0;
        while (offset + 512 <= tar.length && tar[offset] != 0) {
            final var name = tarText(tar, offset, 100);
            final var prefix = tarText(tar, offset + 345, 155);
            final var fullName = prefix.isEmpty() ? name : prefix + "/" + name;
            final var size = Long.parseLong(tarText(tar, offset + 124, 12).trim(), 8);
            final var contentStart = offset + 512;
            if (fullName.equals(wantedName)) {
                return Optional.of(new String(tar, contentStart, (int) size, StandardCharsets.UTF_8));
            }
            offset = contentStart + (int) ((size + 511) / 512 * 512);
        }
        return Optional.empty();
    }

    private static String tarText(final byte[] tar, final int start, final int length) {
        var end = start;
        while (end < start + length && tar[end] != 0) {
            end++;
        }
        return new String(tar, start, end - start, StandardCharsets.UTF_8);
    }

    private static Path writeJavaFile(final Arguments arguments, final String uiUriTypesJson) throws IOException {
        final var constants = new StringBuilder();
        for (final Object entry : (List<?>) Json.parse(uiUriTypesJson)) {
            final var uiUriType = asMap(entry);
            final var name = (String) uiUriType.get("name");
            if (name == null || !name.matches("[A-Z][A-Z0-9_]*")) {
                throw new TypesLibraryNotFound("ui-uri-types.json holds the name '" + name
                        + "', which is no Java constant.");
            }
            final var description = String.valueOf(uiUriType.getOrDefault("description", name))
                    .replace("*/", "*&#47;");
            constants.append("""

                        /** %s */
                        public static final String %s = "%s";
                    """.formatted(description, name, name));
        }
        final var source = """
                package %s;

                /**
                 * The values of ui-uri-type this cockpit user interface understands.
                 *
                 * <p>Written by the build from ui-uri-types.json of the types library. Do not change it here.
                 */
                public final class UiUriTypes {
                %s
                    private UiUriTypes() {
                    }

                }
                """.formatted(arguments.javaPackage(), constants);
        final var folder = arguments.target().resolve(arguments.javaPackage().replace('.', '/'));
        Files.createDirectories(folder);
        final var javaFile = folder.resolve("UiUriTypes.java");
        Files.writeString(javaFile, source);
        return javaFile;
    }

    private static String wayOut(final Arguments arguments, final String reason) {
        return """
                The types library %s %s was not found.
                  Registry %s: %s
                Publish a snapshot into the local registry, then build again:
                  1. docker compose up -d                 (in this repository, starts the local registry)
                  2. npm ci && npm run publish:snapshot   (in %s)
                """.formatted(arguments.packageName(), arguments.version(), arguments.registry(), reason,
                UI_REPOSITORY_FOLDER);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(final Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    record Arguments(String packageName, String version, String registry, String javaPackage, Path target) {

        static Arguments parse(final String... args) {
            final var values = new LinkedHashMap<String, String>();
            for (final String argument : args) {
                final var equals = argument.indexOf('=');
                if (!argument.startsWith("--") || equals < 0) {
                    throw new IllegalArgumentException("Unknown argument '" + argument + "', expected --name=value.");
                }
                values.put(argument.substring(2, equals), argument.substring(equals + 1));
            }
            return new Arguments(
                    required(values, "package"),
                    required(values, "version"),
                    required(values, "registry").replaceAll("/+$", ""),
                    required(values, "java-package"),
                    Path.of(required(values, "target")));
        }

        private static String required(final Map<String, String> values, final String name) {
            final var value = values.get(name);
            if (value == null || value.isBlank()) {
                throw new IllegalArgumentException("The argument --" + name + " is missing.");
            }
            return value;
        }

    }

    /** Talks to the npm registry, and waits a few seconds at most for each answer. */
    record Registry(String address, HttpClient client) {

        Registry(final String address) {
            this(address, HttpClient.newBuilder()
                    .connectTimeout(WAIT_FOR_THE_REGISTRY)
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build());
        }

        /** The document {@code npm view} reads. The slash of the scope is written as %2f. */
        Map<String, Object> packageDocument(final String packageName) throws InterruptedException {
            final var address = address() + "/" + URLEncoder.encode(packageName, StandardCharsets.UTF_8)
                    .replace("%40", "@").replace("%2F", "%2f");
            return asMap(Json.parse(new String(get(address), StandardCharsets.UTF_8)));
        }

        byte[] download(final String tarball) throws InterruptedException {
            return get(tarball);
        }

        private byte[] get(final String address) throws InterruptedException {
            final var request = HttpRequest.newBuilder(URI.create(address))
                    .timeout(WAIT_FOR_THE_REGISTRY)
                    .GET()
                    .build();
            final HttpResponse<byte[]> response;
            try {
                response = client().send(request, HttpResponse.BodyHandlers.ofByteArray());
            } catch (HttpTimeoutException timeout) {
                throw new TypesLibraryNotFound("no answer within " + WAIT_FOR_THE_REGISTRY.toSeconds() + " seconds.");
            } catch (ConnectException refused) {
                throw new TypesLibraryNotFound("no answer (connection refused).");
            } catch (IOException failed) {
                throw new TypesLibraryNotFound("no answer (" + failed + ").");
            }
            if (response.statusCode() == 404) {
                throw new TypesLibraryNotFound("it does not know the package (404).");
            }
            if (response.statusCode() != 200) {
                throw new TypesLibraryNotFound("it answered " + response.statusCode() + " for " + address + ".");
            }
            return response.body();
        }

    }

    /** Ends the build with the way out, instead of a stack trace. */
    static final class TypesLibraryNotFound extends RuntimeException {

        TypesLibraryNotFound(final String reason) {
            super(reason, null, false, false);
        }

    }

    /** Just enough JSON for the package document of a registry and for ui-uri-types.json. */
    static final class Json {

        private final String text;

        private int position;

        private Json(final String text) {
            this.text = text;
        }

        static Object parse(final String text) {
            final var json = new Json(text);
            final var value = json.value();
            json.skipWhitespace();
            if (json.position != text.length()) {
                throw json.failure("the end of the text");
            }
            return value;
        }

        private Object value() {
            skipWhitespace();
            if (position >= text.length()) {
                throw failure("a value");
            }
            return switch (text.charAt(position)) {
                case '{' -> object();
                case '[' -> array();
                case '"' -> string();
                case 't' -> literal("true", Boolean.TRUE);
                case 'f' -> literal("false", Boolean.FALSE);
                case 'n' -> literal("null", null);
                default -> number();
            };
        }

        private Map<String, Object> object() {
            final var object = new LinkedHashMap<String, Object>();
            position++;
            skipWhitespace();
            if (peek('}')) {
                position++;
                return object;
            }
            while (true) {
                skipWhitespace();
                final var key = string();
                skipWhitespace();
                expect(':');
                object.put(key, value());
                skipWhitespace();
                if (peek(',')) {
                    position++;
                    continue;
                }
                expect('}');
                return object;
            }
        }

        private List<Object> array() {
            final var array = new ArrayList<Object>();
            position++;
            skipWhitespace();
            if (peek(']')) {
                position++;
                return array;
            }
            while (true) {
                array.add(value());
                skipWhitespace();
                if (peek(',')) {
                    position++;
                    continue;
                }
                expect(']');
                return array;
            }
        }

        private String string() {
            expect('"');
            final var result = new StringBuilder();
            while (position < text.length()) {
                final var character = text.charAt(position++);
                if (character == '"') {
                    return result.toString();
                }
                if (character != '\\') {
                    result.append(character);
                    continue;
                }
                final var escaped = text.charAt(position++);
                switch (escaped) {
                    case 'n' -> result.append('\n');
                    case 't' -> result.append('\t');
                    case 'r' -> result.append('\r');
                    case 'b' -> result.append('\b');
                    case 'f' -> result.append('\f');
                    case 'u' -> {
                        result.append((char) Integer.parseInt(text.substring(position, position + 4), 16));
                        position += 4;
                    }
                    default -> result.append(escaped);
                }
            }
            throw failure("the end of a string");
        }

        private Object number() {
            final var start = position;
            while (position < text.length() && "+-0123456789.eE".indexOf(text.charAt(position)) >= 0) {
                position++;
            }
            if (start == position) {
                throw failure("a value");
            }
            return Double.valueOf(text.substring(start, position));
        }

        private Object literal(final String word, final Object value) {
            if (!text.startsWith(word, position)) {
                throw failure(word);
            }
            position += word.length();
            return value;
        }

        private void skipWhitespace() {
            while (position < text.length() && Character.isWhitespace(text.charAt(position))) {
                position++;
            }
        }

        private boolean peek(final char wanted) {
            return position < text.length() && text.charAt(position) == wanted;
        }

        private void expect(final char wanted) {
            if (!peek(wanted)) {
                throw failure("'" + wanted + "'");
            }
            position++;
        }

        private TypesLibraryNotFound failure(final String expected) {
            return new TypesLibraryNotFound("its answer is no JSON: expected " + expected + " at " + position + ".");
        }

    }

}
