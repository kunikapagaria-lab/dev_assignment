import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import LoginForm from './LoginForm';
import { EMPLOYEES } from '@/lib/users';

export default async function Home() {
  const me = await getSession();
  if (me) redirect(`/${me.role}`);
  return <LoginForm employees={EMPLOYEES.map(({ id, name }) => ({ id, name }))} />;
}
