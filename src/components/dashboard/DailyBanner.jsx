import "./daily-banner.css";

// A single hit area includes the image and the visible action.
export default function DailyBanner({
  image,
  title,
  detail,
  action,
  label,
  className = "",
  onClick,
  disabled,
  headingId,
  imageClass,
  children,
  badge,
}) {
  const Tag = onClick || label ? "button" : "div";
  return (
    <Tag
      className={`daily-banner ${className}`}
      {...(Tag === "button"
        ? { type: "button", onClick, disabled, "aria-label": label }
        : {})}
    >
      <span className="daily-banner__image">
        {typeof image === "string" ? (
          <img className={imageClass} src={image} alt="" decoding="async" />
        ) : (
          image
        )}
        {badge}
      </span>
      <span className="daily-banner__copy">
        <strong
          id={headingId}
          role={headingId ? "heading" : undefined}
          aria-level={headingId ? 2 : undefined}
        >
          {title}
        </strong>
        {detail && <span className="daily-banner__detail">{detail}</span>}
      </span>
      {action && <span className="daily-banner__action">{action}</span>}
      {children}
    </Tag>
  );
}
