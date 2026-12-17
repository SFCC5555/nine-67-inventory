// Terminal prompt that hides what is typed (for passwords: never pass them as arguments, they stay in the
// shell history).
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export async function askHidden(prompt: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const answer = rl.question(prompt);
  muted = true; // hide what is typed after the prompt
  const value = await answer;
  rl.close();
  process.stdout.write("\n");
  return value;
}
