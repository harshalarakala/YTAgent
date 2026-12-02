import React from "react";

export function trackGlass(event: React.MouseEvent<HTMLElement>): void {
  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  element.style.setProperty("--mouse-x", `${x}%`);
  element.style.setProperty("--mouse-y", `${y}%`);
}
