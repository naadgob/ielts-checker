"use client";

import { blankGroup, blankPhrase, type GroupForm } from "@/lib/content/form";
import { Fields, Rows } from "./Fields";

/** "Useful phrases by meaning", the same in a topic and in an article. */
export function Groups({ groups, change }: { groups: GroupForm[]; change: (groups: GroupForm[]) => void }) {
  return <Rows items={groups} change={change} blank={blankGroup} name="Group" add="Add group">
    {(group, set, index) => <>
      <Fields path={`phraseGroups.${index}`} value={group} change={set}
        columns={[{ key: "meaning", label: "Meaning of the group" }]} />
      <Rows items={group.phrases} change={phrases => set({ ...group, phrases })} blank={blankPhrase}
        name="Phrase" add="Add phrase to this group">
        {(phrase, setPhrase, number) => <Fields path={`phraseGroups.${index}.phrases.${number}`} value={phrase} change={setPhrase}
          columns={[
            { key: "phrase", label: "Phrase" },
            { key: "example", label: "Example sentence", area: true, rows: 1 },
            { key: "note", label: "Note (not needed)" },
          ]} />}
      </Rows>
    </>}
  </Rows>;
}
