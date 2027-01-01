type Props = {
  /** Such as `1 250 m`; null where nothing was climbed. */
  up: string | null;
  down: string;
  /** On a phone the way down stands under the way up, where the word for a number would be. */
  stacks?: boolean;
};

/** `↑ 1 250 m ↓ 1 480 m`, heard as up and down. */
export const UpDown = ({ up, down, stacks = false }: Props) => (
  <span className={stacks ? 'up-down stacks' : 'up-down'}>
    {up !== null && (
      <span>
        <span role="img" aria-label="up">↑</span> {up}
      </span>
    )}{' '}
    <span>
      <span role="img" aria-label="down">↓</span> {down}
    </span>
  </span>
);
