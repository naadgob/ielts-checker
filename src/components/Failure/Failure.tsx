"use client";

import { Button } from "../Button/Button";
import { Cover } from "../Cover/Cover";

export function Failure() {
  return <Cover>
    <h2>We could not open this page.</h2>
    <p>Your work is safe on this device. Try again in a minute.</p>
    {/* A full reload: it also brings back who is signed in. */}
    <Button primary onClick={() => window.location.reload()}>Try again</Button>
  </Cover>;
}
