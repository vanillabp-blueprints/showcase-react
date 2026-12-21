import { names, PROCESS } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

function LoanPage({ workflow, area }) {
  return (
    <article data-testid="case-page" data-area={area}>
      <h2>{workflow?.title?.en}</h2>
    </article>
  );
}

defineReactElement(names.workflow(PROCESS, 'page'), LoanPage);
