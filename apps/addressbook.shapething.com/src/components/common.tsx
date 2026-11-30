import { SHAPE_FILE } from "../addressBook.ts";

export const Waiting = ({ children }: { children: string }) => (
  <p className="waiting">{children}</p>
);
export const MissingShape = () => (
  <p className="notice notice--error">
    {SHAPE_FILE} needs a shape with <code>sh:targetClass schema:Person</code> to show a person
    through, and one that is also an <code>ab:ListShape</code> to list them with. Add them to the
    file, or reset the shape from the menu, and open the folder again.
  </p>
);
export const peopleCount = (count: number) => (count === 1 ? "1 person" : `${count} people`);
