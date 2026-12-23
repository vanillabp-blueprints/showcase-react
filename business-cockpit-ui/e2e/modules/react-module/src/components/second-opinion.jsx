// A dialog of the module. It shows the question it was opened with and closes with the answer.
// When closeDialog resolves, the dialog notes whether it was still on the page, so a test can see
// that the promise resolves before the dialog closes.
export function SecondOpinion({ data, closeDialog, element }) {
  const answer = (agreed) =>
    closeDialog({ agreed }).then(() => {
      document.body.dataset.closeDialogResolvedWhileOpen = String(element.isConnected);
    });
  return (
    <section data-testid="second-opinion-dialog">
      <p data-testid="question">{data?.question}</p>
      <button type="button" data-testid="agree" onClick={() => answer(true)}>
        Agree
      </button>
      <button type="button" data-testid="disagree" onClick={() => answer(false)}>
        Disagree
      </button>
    </section>
  );
}
