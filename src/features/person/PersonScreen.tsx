import { useLocalSearchParams } from 'expo-router';

import { PersonView } from '@/features/person/PersonView';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PersonView id={id} />;
}
