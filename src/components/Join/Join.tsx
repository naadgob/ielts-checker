import { Button } from "../Button/Button";
import { Cover } from "../Cover/Cover";

export function Join({ student, signedInAs }: { student: { name: string; code: string } | null; signedInAs: string | null }) {
  if (!student) return <Cover><p>This link does not work. Ask your teacher for a new one.</p></Cover>;

  return <Cover>
    <h2>Hi, {student.name}</h2>
    {signedInAs && <p>You are signed in as {signedInAs} on this device.</p>}
    <p>Open this link in Chrome or Safari, not inside a messenger. The site will remember you there.</p>
    {/* A plain form: it works before the scripts load. */}
    <form method="post" action="/api/join">
      <input type="hidden" name="code" value={student.code} />
      <Button type="submit" primary>{signedInAs ? `Continue as ${student.name}` : "Start"}</Button>
    </form>
    <p>Keep this link for your other devices.</p>
  </Cover>;
}
