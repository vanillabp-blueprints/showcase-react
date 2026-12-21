// The page of devShellPages of the tests: it shows the user and the language it gets.
export function TestDataPage({ currentUser, language }) {
  return (
    <section data-testid="test-data-page">
      <p data-testid="test-data-user">{currentUser?.id ?? 'nobody'}</p>
      <p data-testid="test-data-language">{language}</p>
    </section>
  );
}
