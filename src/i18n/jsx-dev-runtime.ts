// The development build's JSX runtime, translating the same way as ./jsx-runtime.ts.

import * as R from 'react/jsx-dev-runtime';
import { translateProps } from './jsx-runtime';

export const Fragment = R.Fragment;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function jsxDEV(type: any, props: any, key: any, isStatic: any, source: any, self: any): React.ReactElement {
  return R.jsxDEV(type, translateProps(type, props), key, isStatic, source, self);
}
