export { Link, type LinkProps } from './components/link';
export { Markdown, type MarkdownProps } from './components/markdown';
export { Avatar, Badge, Empty, Pagination, type PaginationProps, Tag } from './components/ui';
// Components
export { UserName } from './components/user-name';

// Context
export {
  type PageData, usePageData, useSetPageData,
  useUiContext, useUiHints, useUserContext,
} from './context/page-data';
export { type RouterState, useNavigate, useRouterState } from './context/router';
export { type UrlParams, useBuildUrl } from './hooks/use-build-url';
export { useDocumentTitle } from './hooks/use-document-title';
export { useNow } from './hooks/use-now';

// i18n
export { t, useT } from './i18n';

// Registry
export type {
  Interceptor, InterceptorEntry, InterceptorOptions,
  PluginAPI, PluginDefinition,
  SlotName,
} from './registry';
export { defineSlot } from './registry';

export { rootUserClass } from './utils/user';
// Shared dependencies
export { default as React } from 'react';
export { default as ReactDOM } from 'react-dom/client';

export { default as jsxRuntime } from 'react/jsx-runtime';
