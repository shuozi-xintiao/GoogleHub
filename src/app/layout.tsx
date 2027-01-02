import type { Metadata } from 'next';
import './globals.css';
import './workspace.css';
import './views.css';
import './companion.css';

export const metadata: Metadata = {
  title: 'GoogleHub',
  description: 'Google AI Pro 智能工作台',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
