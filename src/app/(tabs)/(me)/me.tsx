import { useDbQuery } from '@/db/live';
import { getSelfId } from '@/db/repo/connections';
import { PersonView } from '@/features/person/PersonView';

/** Your own profile: the same screen as everyone else's, plus Settings. Created at startup. */
export default function MeScreen() {
  const id = useDbQuery(() => getSelfId());
  return id ? <PersonView id={id} isSelf /> : null;
}
