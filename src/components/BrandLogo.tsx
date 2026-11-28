interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer rounded folder-book silhouette */}
      <rect
        x="2"
        y="3"
        width="28"
        height="26"
        rx="7.5"
        fill="var(--user-accent, #2563eb)"
        fillOpacity="0.12"
        stroke="var(--user-accent, #2563eb)"
        strokeWidth="1.75"
      />
      {/* Folder tab & shelf divider */}
      <path
        d="M7 11.5C7 10.1193 8.11929 9 9.5 9H13.4C14.01 9 14.59 9.26 14.99 9.72L16.1 11H22.5C23.8807 11 25 12.1193 25 13.5V21.5C25 22.8807 23.8807 24 22.5 24H9.5C8.11929 24 7 22.8807 7 21.5V11.5Z"
        fill="var(--user-accent, #2563eb)"
        fillOpacity="0.16"
        stroke="var(--user-accent, #2563eb)"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      {/* Stylized cloud-arch inside the folder */}
      <path
        d="M12 19.5H20.1C21.15 19.5 22 18.67 22 17.65C22 16.71 21.28 15.94 20.36 15.82C19.99 14.48 18.77 13.5 17.32 13.5C15.65 13.5 14.28 14.78 14.16 16.41C13.94 16.34 13.71 16.3 13.47 16.3C12.22 16.3 11.2 17.29 11.2 18.52C11.2 19.06 11.56 19.5 12 19.5Z"
        fill="var(--user-accent, #2563eb)"
      />
    </svg>
  );
}
