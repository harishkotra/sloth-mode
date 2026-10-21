export type SlothState = 'idle' | 'working' | 'settled';

interface SlothProps {
  state?: SlothState;
  className?: string;
  title?: string;
  /** drifting z's, for a sloth that has been waiting a while */
  sleepy?: boolean;
}

/**
 * The sloth. Drawn by hand, no assets, no network.
 * It drops onto the vine when the page loads, sways, blinks, shuffles its grip
 * while it works, and dozes off if you leave it alone. All CSS, no spinners.
 */
export default function Sloth({ state = 'idle', className = '', title = 'a sloth, hanging', sleepy = false }: SlothProps) {
  return (
    <svg
      viewBox="0 0 220 200"
      className={`sloth state-${state} ${sleepy ? 'is-sleepy' : ''} ${className}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <path className="sloth-vine" d="M2 18 Q110 34 218 14" fill="none" />
      <g className="sloth-swing">
        <g className="sloth-far-arm">
          <path className="sloth-limb sloth-arm-r" d="M133 74 C147 46 143 28 138 20" fill="none" />
          <g className="sloth-claws">
            <path d="M134 20 l-5 -9" />
            <path d="M138 20 l0 -10" />
            <path d="M143 21 l5 -9" />
          </g>
        </g>

        <g className="sloth-near-arm">
          <path className="sloth-limb sloth-arm-l" d="M97 74 C86 46 89 28 94 20" fill="none" />
          <g className="sloth-claws">
            <path d="M90 20 l-5 -9" />
            <path d="M94 20 l0 -10" />
            <path d="M99 21 l5 -9" />
          </g>
        </g>

        <g className="sloth-core">
          <ellipse className="sloth-fur" cx="115" cy="98" rx="47" ry="34" />
          <path className="sloth-limb" d="M99 128 C92 148 96 162 100 174" fill="none" />
          <path className="sloth-limb" d="M131 128 C138 148 134 162 130 174" fill="none" />
          <g className="sloth-claws sloth-feet">
            <path d="M96 176 l-5 8" />
            <path d="M101 177 l0 9" />
            <path d="M106 176 l5 8" />
            <path d="M126 176 l-5 8" />
            <path d="M131 177 l0 9" />
            <path d="M136 176 l5 8" />
          </g>

          <g className="sloth-head">
            <circle className="sloth-fur" cx="72" cy="86" r="31" />
            <ellipse className="sloth-patch" cx="62" cy="80" rx="13" ry="11" transform="rotate(-14 62 80)" />
            <ellipse className="sloth-patch" cx="88" cy="80" rx="12" ry="11" transform="rotate(14 88 80)" />
            <circle className="sloth-eye" cx="61" cy="79" r="3.2" />
            <circle className="sloth-eye" cx="87" cy="79" r="3.2" />
            <ellipse className="sloth-lid" cx="61" cy="79.5" rx="4.6" ry="4" />
            <ellipse className="sloth-lid" cx="87" cy="79.5" rx="4.4" ry="4" />
            <ellipse className="sloth-nose" cx="75" cy="97" rx="5" ry="3.6" />
            <path className="sloth-smile" d="M64 104 q11 9 22 0" fill="none" />
          </g>
        </g>
      </g>

      <g className="sloth-zzz" aria-hidden="true">
        <text className="zz z1" x="150" y="58">
          z
        </text>
        <text className="zz z2" x="164" y="44">
          z
        </text>
        <text className="zz z3" x="178" y="30">
          z
        </text>
      </g>
    </svg>
  );
}
