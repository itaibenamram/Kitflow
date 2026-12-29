// What a room is made of. Three of the kit's parts name a component in this file.
import { Button } from "./button.jsx";

export function RosterRow({ name, state, doing }) {
  return (
    <div className="roster-row">
      <span className={`av ${state}`}>{name[0]}</span>
      <b>{name}</b>
      <span className="mute">{doing}</span>
    </div>
  );
}

export function Message({ from, at, children }) {
  return (
    <div className="msg">
      <b>{from}</b> <time>{at}</time>
      <div>{children}</div>
    </div>
  );
}

export function WorkCard({ title, status, onOpen }) {
  return (
    <div className="wi">
      <b>{title}</b>
      <span className="chip">{status}</span>
      <Button look="ghost" onClick={onOpen}>Open</Button>
    </div>
  );
}
