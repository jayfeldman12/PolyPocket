import { TabStack } from '@/components/TabStack';

export const unstable_settings = { anchor: 'web' };

export default function Layout() {
  return <TabStack root="web" />;
}
