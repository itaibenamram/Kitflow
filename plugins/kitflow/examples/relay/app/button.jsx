// The product's word buttons. The kit's part `btn` names this component.
export function Button({ look, ...rest }) {
  return <button className={look ? `btn ${look}` : "btn"} {...rest} />;
}
