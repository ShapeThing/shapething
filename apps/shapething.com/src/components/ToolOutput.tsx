import { useEffect, useState } from "react";
import { CodeBlock } from "./CodeBlock";

// The examples of the tools, in src/examples/tools/{name}/{name}.ts. Each exports a function that
// runs the tool and returns what it made.
const examples = import.meta.glob<{ default: () => Promise<unknown> }>("../examples/tools/*/*.ts");

/**
 * Runs a tool example in the browser and shows what it returns, for the Output tab of <Example>.
 */
export function ToolOutput({
  name,
  language,
}: {
  name: string;
  language: "typescript" | "json" | "turtle";
}) {
  const [output, setOutput] = useState<string>();

  useEffect(() => {
    examples[`../examples/tools/${name}/${name}.ts`]()
      .then((example) => example.default())
      .then((value) =>
        setOutput(typeof value === "string" ? value : JSON.stringify(value, null, 2)),
      )
      .catch((error: Error) => setOutput(`Error: ${error.message}`));
  }, [name]);

  return output === undefined ? <p>Running…</p> : <CodeBlock code={output} language={language} />;
}
