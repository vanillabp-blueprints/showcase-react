// The form of the user task "check licence", as one Vue component for the whole page. The cockpit's
// properties come in as attributes, so the form needs no list of props. Besides the title, the form
// has a few buttons which try the functions of the cockpit: a toast, a claim, a dialog of the
// module and a request nobody answers.
import { defineComponent, h, ref } from 'vue';
import { secondOpinionDialog } from '../element-names.js';

export const CheckLicenceForm = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    const opinion = ref();
    const refusal = ref();
    const askForASecondOpinion = async () => {
      const answer = await attrs.openDialog(secondOpinionDialog, { question: `Is the licence of ${attrs.userTask?.title?.en} valid?` });
      opinion.value = answer?.agreed === undefined ? 'none' : answer.agreed ? 'agreed' : 'disagreed';
    };
    const askForSomethingNobodyKnows = () =>
      attrs.request('acme.unknown').then(
        () => (refusal.value = 'none'),
        (error) => (refusal.value = error.code),
      );
    const button = (testId, onClick, text) => h('button', { type: 'button', 'data-testid': testId, onClick }, text);
    return () =>
      h('form', { 'data-testid': 'form', 'data-area': attrs.area }, [
        h('h2', { 'data-testid': 'task-title' }, attrs.userTask?.title?.en),
        h('output', { 'data-testid': 'language' }, attrs.language),
        h('output', { 'data-testid': 'current-user' }, attrs.currentUser ? `${attrs.currentUser.id}: ${attrs.currentUser.groups?.join(', ')}` : ''),
        button('notify-sticky', () => attrs.showNotification({ level: 'warning', text: 'Check the licence.', sticky: true }), 'Warn and stay'),
        button('notify-briefly', () => attrs.showNotification({ level: 'success', text: 'Saved.' }), 'Tell briefly'),
        button('claim', () => attrs.userTask.claim(), 'Claim'),
        button('unknown-action', askForSomethingNobodyKnows, 'Ask for something nobody knows'),
        h('output', { 'data-testid': 'unknown-action-outcome' }, refusal.value),
        button('second-opinion', askForASecondOpinion, 'Ask for a second opinion'),
        h('output', { 'data-testid': 'opinion' }, opinion.value),
      ]);
  },
});
