// A dialog of the module. It shows the question it was opened with and closes with the answer.
import { secondOpinionDialog } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

function SecondOpinion({ data, closeDialog }) {
  return (
    <section data-testid="second-opinion-dialog">
      <p data-testid="question">{data?.question}</p>
      <button type="button" data-testid="agree" onClick={() => closeDialog({ agreed: true })}>
        Agree
      </button>
      <button type="button" data-testid="disagree" onClick={() => closeDialog({ agreed: false })}>
        Disagree
      </button>
    </section>
  );
}

defineReactElement(secondOpinionDialog.element, SecondOpinion);
