/**
 * Goes back one step in the setup, and keeps what was entered. Put it after the main button: Enter in a text field
 * presses the first button of a form. It is shown first by its order.
 */
export const Back = ({ disabled }: { disabled?: boolean }) => (
  <button className="btn big" name="back" value="1" formNoValidate disabled={disabled} style={{ order: -1 }}>
    Back
  </button>
);
