import 'md-editor-rt/lib/style.css';

import zh_TW from '@vavt/cm-extension/dist/locale/zh-TW';
import { config, MdEditor } from 'md-editor-rt';

const pagename = document.documentElement.getAttribute('data-page');
const previewConfig: Record<string, string> = {
  problem_edit: './file/',
  homework_edit: './file/public/',
  contest_edit: './file/public/',
};
const isCreatePage = ['problem_create', 'homework_create', 'contest_create'].includes(pagename);
export const filePreviewPrefix = previewConfig[pagename] || (isCreatePage ? `/file/${UserContext._id}/` : null);

config({
  markdownItConfig(mdit) {
    // The editor calls this synchronously. Its sanitize hook supplies the server preview.
    mdit.render = () => '';
  },
  markdownItPlugins() {
    // disable all default plugins
    return [];
  },
  codeMirrorExtensions(extensions) {
    return extensions.filter((i) => i.type !== 'linkShortener');
  },
  editorConfig: {
    languageUserDefined: {
      'zh-TW': zh_TW,
    },
  },
});

export { MdEditor };
