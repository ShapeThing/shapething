import type { ReactNode } from "react";

// The buttons of a Modal, in a bar at its bottom that stays in view: Cancel first, what the modal is
// for last. In the modal itself or in the one element (a <form>) around all of its content.
export default function ModalActions({ children }: { children: ReactNode }) {
  return <footer className="st-modal__actions">{children}</footer>;
}
