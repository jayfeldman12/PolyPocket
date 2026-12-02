import { TabStack } from '@/components/TabStack';

export const unstable_settings = { anchor: 'me' };

export default function Layout() {
  return <TabStack root="me" rootHeader />;
}
