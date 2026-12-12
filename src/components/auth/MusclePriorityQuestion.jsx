import { useId, useState } from "react";
import QuestionnaireOption from "../shared/QuestionnaireOption";
import "./musclePriorityQuestion.css";

const zones = [
  { id: "arms", label: "Brazos", detail: "Hombros y antebrazos" },
  { id: "chest", label: "Pecho", detail: "Pectorales" },
  { id: "core", label: "Abdomen", detail: "Zona media" },
  { id: "legs", label: "Piernas", detail: "Muslos y pantorrillas" },
];

const avatars = {
  male: {
    src: "/images/avatars/rirfit-training-male.webp",
    paths: {
      arms: "M340 302C302 303 284 341 289 395C299 416 325 418 344 392C363 370 368 320 340 302ZM316 405C285 392 268 444 265 493C262 523 273 538 295 530C320 509 342 443 329 420ZM274 532C254 527 241 548 233 578C223 616 216 670 220 709C222 728 234 730 242 707L292 573C300 548 294 537 274 532ZM665 302C703 303 720 341 714 395C705 416 679 418 660 392C641 370 636 320 665 302ZM690 405C721 392 735 444 739 493C742 523 731 538 709 530C684 509 662 443 675 420ZM730 532C750 527 763 548 771 578C783 621 791 674 786 709C784 728 772 730 764 707L712 573C704 548 710 537 730 532Z",
      chest: "M482 299C453 292 414 296 387 320C364 342 354 388 374 415C398 441 462 432 488 409C503 384 502 313 482 299ZM525 299C554 292 593 296 620 320C643 342 653 388 633 415C609 441 545 432 519 409C504 384 505 313 525 299Z",
      core: "M414 438C439 427 466 426 488 434C499 440 506 439 518 433C545 425 577 431 601 447C618 465 615 510 603 557C592 616 559 634 503 635C446 633 419 621 405 574C393 534 387 460 414 438Z",
      legs: "M385 726C408 690 438 703 453 737C472 785 473 886 455 945C446 975 425 1003 402 997C377 990 364 942 360 899C349 842 356 769 385 726ZM616 726C593 690 563 703 548 737C529 785 528 886 546 945C555 975 576 1003 599 997C624 990 637 942 641 899C652 842 645 769 616 726ZM356 1097C380 1070 413 1092 419 1132C430 1190 400 1272 374 1325C356 1342 344 1294 340 1254C333 1187 333 1128 356 1097ZM647 1097C623 1070 590 1092 584 1132C573 1190 603 1272 629 1325C647 1342 659 1294 663 1254C670 1187 670 1128 647 1097Z",
    },
  },
  female: {
    src: "/images/avatars/rirfit-training-female.webp",
    paths: {
      arms: "M383 296C352 291 325 316 319 350C314 373 323 394 342 394C364 383 391 353 396 318ZM341 396C315 392 299 435 293 476C287 513 294 538 309 538C335 527 351 480 358 444C363 418 358 403 341 396ZM293 533C269 536 253 574 246 607C237 644 225 680 223 709C227 728 239 717 248 695L313 570C325 542 309 530 293 533ZM636 296C667 291 694 316 700 350C705 373 696 394 677 394C655 383 628 353 623 318ZM678 396C704 392 720 435 726 476C732 513 725 538 710 538C684 527 668 480 661 444C656 418 661 403 678 396ZM726 533C750 536 766 574 773 607C782 644 794 680 796 709C792 728 780 717 771 695L706 570C694 542 710 530 726 533Z",
      chest: "M418 323C443 327 458 344 482 346L500 354C503 374 500 402 485 412C456 425 416 417 400 395C389 377 403 343 418 323ZM600 323C575 327 560 344 536 346L518 354C515 374 518 402 533 412C562 425 602 417 618 395C629 377 615 343 600 323Z",
      core: "M422 497C451 485 479 486 510 487C542 486 570 485 599 497C615 510 609 537 607 554C606 581 620 597 601 610C564 630 455 630 417 610C399 597 413 581 412 554C410 537 404 510 422 497Z",
      legs: "M390 694C411 668 449 677 467 710C488 751 478 833 466 885C456 925 453 981 423 1007C394 1008 367 953 361 901C352 845 354 751 390 694ZM626 694C605 668 567 677 549 710C528 751 538 833 550 885C560 925 563 981 593 1007C622 1008 649 953 655 901C664 845 662 751 626 694ZM356 1104C371 1081 407 1094 422 1128C441 1185 405 1277 380 1337C363 1359 350 1310 345 1267C335 1208 331 1140 356 1104ZM657 1104C642 1081 606 1094 591 1128C572 1185 608 1277 633 1337C650 1359 663 1310 668 1267C678 1208 682 1140 657 1104Z",
    },
  },
};

export default function MusclePriorityQuestion({ sex, selected, onChange, disabled }) {
  const avatar = avatars[sex === "female" ? "female" : "male"];
  const gradientId = useId();
  const [preview, setPreview] = useState("");
  const toggle = (id) => {
    if (disabled) return;
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  };

  return (
    <fieldset aria-label="Zonas musculares" disabled={disabled} className="questionnaire-answers muscle-priority">
      <div className="muscle-priority__avatar">
        <img src={avatar.src} alt="" />
        <svg viewBox="0 0 1024 1536" aria-hidden="true" className="muscle-priority__overlay">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#ffbf8e" />
              <stop offset="0.6" stopColor="#f47d63" />
              <stop offset="1" stopColor="#da4e3b" />
            </linearGradient>
          </defs>
          {zones.map(({ id }) => (
            <path key={id} d={avatar.paths[id]} fill={`url(#${gradientId})`} data-muscle-zone={id}
              data-selected={selected.includes(id)} data-preview={preview === id}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setPreview(id); }}
              onPointerLeave={() => setPreview("")} onClick={() => toggle(id)} />
          ))}
        </svg>
      </div>
      <div className="muscle-priority__options">
        {zones.map(({ id, label, detail }) => (
          <button key={id} type="button" className="questionnaire-option questionnaire-option--text-only"
            aria-label={label} aria-pressed={selected.includes(id)} data-preview={preview === id}
            onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setPreview(id); }}
            onBlur={() => setPreview("")}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setPreview(id); }}
            onPointerLeave={() => setPreview("")} onClick={() => toggle(id)}>
            <QuestionnaireOption label={label} detail={detail} selected={selected.includes(id)} />
          </button>
        ))}
        <p className="muscle-priority__count" aria-live="polite">{selected.length} de {zones.length} seleccionadas</p>
      </div>
    </fieldset>
  );
}
