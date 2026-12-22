// Small inline icons. All decorative: buttons carry their own accessible names.

export type IconProps = { size?: number }

const Svg = ({ size = 20, children }: IconProps & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="currentColor">
    {children}
  </svg>
)

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </Svg>
)

export const PauseIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </Svg>
)

export const NextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 6.5v11a1 1 0 0 0 1.55.83L14 13.2V17a1 1 0 0 0 2 0V7a1 1 0 0 0-2 0v3.8L6.55 5.67A1 1 0 0 0 5 6.5z" transform="translate(2 0)" />
  </Svg>
)

export const PreviousIcon = (p: IconProps) => (
  <Svg {...p}>
    <g transform="matrix(-1 0 0 1 24 0)">
      <path d="M5 6.5v11a1 1 0 0 0 1.55.83L14 13.2V17a1 1 0 0 0 2 0V7a1 1 0 0 0-2 0v3.8L6.55 5.67A1 1 0 0 0 5 6.5z" transform="translate(2 0)" />
    </g>
  </Svg>
)

export const ShuffleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M4 7h3c4 0 6 10 10 10h3M4 17h3c1.6 0 2.9-1.6 4-3.5M13 10.5C14.1 8.6 15.4 7 17 7h3"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path d="M18 4.5v5l3-2.5zM18 14.5v5l3-2.5z" />
  </Svg>
)

/** Loop icon; `one` adds a small "1" for looping a single song. */
export const LoopIcon = ({ one = false, ...p }: IconProps & { one?: boolean }) => (
  <Svg {...p}>
    <path
      d="M5 12V10a3 3 0 0 1 3-3h10M19 12v2a3 3 0 0 1-3 3H6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path d="M16 4v6l3.5-3zM8 14v6l-3.5-3z" />
    {one && (
      <path d="M10.5 10.5 12 9.3v5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    )}
  </Svg>
)

export const VolumeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.5v5a1 1 0 0 0 1 1h3l4.4 3.6A1 1 0 0 0 14 18.3V5.7a1 1 0 0 0-1.6-.8L8 8.5H5a1 1 0 0 0-1 1z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </Svg>
)

export const SpeedIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 18.5a9 9 0 1 1 14 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M12 14l4-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="14" r="2" />
  </Svg>
)

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
  </Svg>
)

export const QueueIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="13" height="2" rx="1" />
    <rect x="3" y="11" width="13" height="2" rx="1" />
    <rect x="3" y="17" width="8" height="2" rx="1" />
    <path d="M15 15.5v5l4.5-2.5z" />
  </Svg>
)

export const AddToQueueIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="13" height="2" rx="1" />
    <rect x="3" y="11" width="9" height="2" rx="1" />
    <rect x="3" y="17" width="9" height="2" rx="1" />
    <path d="M18 12a1 1 0 0 1 1 1v2.5h2.5a1 1 0 0 1 0 2H19V20a1 1 0 0 1-2 0v-2.5h-2.5a1 1 0 0 1 0-2H17V13a1 1 0 0 1 1-1z" />
  </Svg>
)

export const LockIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2 0h6V8a3 3 0 0 0-6 0z" />
  </Svg>
)

export const NoteIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 17.5V6.7a1 1 0 0 1 .76-.97l8-2A1 1 0 0 1 19 4.7v10.8a2.5 2.5 0 1 1-2-2.45V8.3l-6 1.5v7.7a2.5 2.5 0 1 1-2-2.45z" />
  </Svg>
)

export const HeartIcon = ({ filled = false, ...p }: IconProps & { filled?: boolean }) => (
  <Svg {...p}>
    <path
      d="M12 20.3l-1.2-1.1C6.4 15.3 3.5 12.6 3.5 9.3A4.6 4.6 0 0 1 8.1 4.7c1.5 0 3 .7 3.9 1.9a5.1 5.1 0 0 1 3.9-1.9 4.6 4.6 0 0 1 4.6 4.6c0 3.3-2.9 6-7.3 9.9z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </Svg>
)

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M11 5a1 1 0 0 1 2 0v6h6a1 1 0 0 1 0 2h-6v6a1 1 0 0 1-2 0v-6H5a1 1 0 0 1 0-2h6z" />
  </Svg>
)

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z" />
    <path d="M15.3 16.7a1 1 0 0 1 1.4-1.4l4 4a1 1 0 0 1-1.4 1.4z" />
  </Svg>
)

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.3 6.3a1 1 0 0 1 1.4 0L12 10.6l4.3-4.3a1 1 0 1 1 1.4 1.4L13.4 12l4.3 4.3a1 1 0 0 1-1.4 1.4L12 13.4l-4.3 4.3a1 1 0 0 1-1.4-1.4l4.3-4.3-4.3-4.3a1 1 0 0 1 0-1.4z" />
  </Svg>
)

export const DragIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </Svg>
)

export const AlbumIcon = (p: IconProps) => (
  <Svg {...p}>
    <path fillRule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" />
  </Svg>
)

export const ArtistIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
  </Svg>
)

export const PlaylistIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="4" width="13" height="2.4" rx="1.2" />
    <rect x="2" y="10" width="13" height="2.4" rx="1.2" />
    <rect x="2" y="16" width="8" height="2.4" rx="1.2" />
    <path d="M17 4.6a.6.6 0 0 1 .6-.6H22v2.6h-2.6v11a3 3 0 1 1-2.4-2.94z" />
  </Svg>
)

/** Points left (collapse); the sidebar flips it to point right when collapsed. */
export const SidebarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h2V5zm4 0v14h8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" />
    <path d="M16.2 8.3a1 1 0 0 1 0 1.4L13.9 12l2.3 2.3a1 1 0 0 1-1.4 1.4l-3-3a1 1 0 0 1 0-1.4l3-3a1 1 0 0 1 1.4 0z" />
  </Svg>
)

export const FolderIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 6a2 2 0 0 1 2-2h5.2a2 2 0 0 1 1.4.6l1.6 1.6H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" />
  </Svg>
)

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.5 16.17 5.33 12a1 1 0 0 0-1.41 1.41l4.87 4.88a1 1 0 0 0 1.42 0l10.37-10.38a1 1 0 0 0-1.41-1.41z" />
  </Svg>
)

export const ClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 2a1 1 0 0 1 1 1v4.59l2.7 2.7a1 1 0 0 1-1.4 1.42l-3-3A1 1 0 0 1 11 12V7a1 1 0 0 1 1-1z" />
  </Svg>
)

export const EditIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15.6 4.4a2 2 0 0 1 2.83 0l1.17 1.17a2 2 0 0 1 0 2.83L9.3 18.7a1 1 0 0 1-.46.26l-4.1 1.03a.6.6 0 0 1-.73-.73l1.03-4.1a1 1 0 0 1 .26-.46L15.6 4.4zm-.6 3.43L7.1 15.72l-.55 2.18 2.18-.55L16.62 9.45 15 7.83z" />
  </Svg>
)

export const MoreIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </Svg>
)

export const PlayNextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 5.5v7a1 1 0 0 0 1.5.86l6-3.5a1 1 0 0 0 0-1.72l-6-3.5A1 1 0 0 0 3 5.5z" />
    <rect x="13" y="8" width="8" height="2" rx="1" />
    <rect x="3" y="16" width="18" height="2" rx="1" />
  </Svg>
)

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 3a1 1 0 0 0-1 1v1H5a1 1 0 0 0 0 2h.1l.8 12.1A2 2 0 0 0 7.9 21h8.2a2 2 0 0 0 2-1.9L18.9 7h.1a1 1 0 1 0 0-2h-3V4a1 1 0 0 0-1-1zm1 2h4v0H10zM7.1 7h9.8l-.8 12H7.9zM10 9.5a1 1 0 0 1 1 1v5a1 1 0 0 1-2 0v-5a1 1 0 0 1 1-1zm4 0a1 1 0 0 1 1 1v5a1 1 0 0 1-2 0v-5a1 1 0 0 1 1-1z" />
  </Svg>
)

/** Settings (REQ-UI-004). */
export const GearIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z" />
  </Svg>
)

/** A speech bubble with lines of text (REQ-LYR-001). */
export const LyricsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7.5L7 20.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 4v1.6h10V8H7zm0 3.4V13h7v-1.6H7z" />
  </Svg>
)

/** Four corners pointing out: the lyrics panel opens the full-screen player on Lyrics (REQ-UI-026). */
export const ExpandIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z" />
  </Svg>
)

/** A picture: the full-screen player's Cover view (REQ-UI-026). */
export const CoverIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v10.6l3.3-3.3a1 1 0 0 1 1.4 0l2.8 2.8 4.3-4.3a1 1 0 0 1 1.4 0L19 11.6V5H5zm3.5 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" />
  </Svg>
)

/** Bars of different heights: the full-screen player's Visualizer view (REQ-UI-026). */
export const VisualizerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9a1 1 0 0 1 2 0v6a1 1 0 0 1-2 0V9zm4-4a1 1 0 0 1 2 0v14a1 1 0 0 1-2 0V5zm4 3a1 1 0 0 1 2 0v8a1 1 0 0 1-2 0V8zm4-5a1 1 0 0 1 2 0v18a1 1 0 0 1-2 0V3zm4 7a1 1 0 0 1 2 0v4a1 1 0 0 1-2 0v-4z" />
  </Svg>
)

/** Closes the full-screen player, which slides down (REQ-UI-026). */
export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5.3 8.3a1 1 0 0 1 1.4 0l5.3 5.29 5.3-5.3a1 1 0 0 1 1.4 1.42l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.42z" />
  </Svg>
)

/** Sliders, for the sound settings (REQ-AUD-001). */
export const SlidersIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 3a1 1 0 0 1 1 1v7.17a3 3 0 0 1 0 5.66V20a1 1 0 0 1-2 0v-3.17a3 3 0 0 1 0-5.66V4a1 1 0 0 1 1-1zm12 0a1 1 0 0 1 1 1v3.17a3 3 0 0 1 0 5.66V20a1 1 0 0 1-2 0v-7.17a3 3 0 0 1 0-5.66V4a1 1 0 0 1 1-1z" />
  </Svg>
)

export const ChevronLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15.7 5.3a1 1 0 0 1 0 1.4L10.41 12l5.3 5.3a1 1 0 0 1-1.42 1.4l-6-6a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.42 0z" />
  </Svg>
)

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8.3 5.3a1 1 0 0 0 0 1.4l5.29 5.3-5.3 5.3a1 1 0 0 0 1.42 1.4l6-6a1 1 0 0 0 0-1.4l-6-6a1 1 0 0 0-1.42 0z" />
  </Svg>
)
