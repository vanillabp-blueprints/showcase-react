// The page of devShellPages of the tests: it shows the user and the language it gets.
import { defineComponent, h } from 'vue';

export const TestDataPage = defineComponent({
  props: { currentUser: { type: Object, required: false }, language: { type: String, required: true } },
  setup(props) {
    return () =>
      h('section', { 'data-testid': 'test-data-page' }, [
        h('p', { 'data-testid': 'test-data-user' }, props.currentUser?.id ?? 'nobody'),
        h('p', { 'data-testid': 'test-data-language' }, props.language),
      ]);
  },
});
