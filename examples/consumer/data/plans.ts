// A TypeScript data file: its default export is the value ({{plans}}); named exports also work.
// Types are checked by the editor and stripped when the run loads it; the Workbench never runs it.
interface Plan {
  name: string;
  seats: number;
}

const plans: Plan[] = [
  { name: 'Solo', seats: 1 },
  { name: 'Team', seats: 5 },
];

export default plans;
