import { Fragment, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Modal from "../shared/Modal";
import { api } from "../../services/api";
import "./coachFollowUpDetail.css";

const PAGE_SIZE = 6;
const MEASURES = [
  ["waist", "Cintura"],
  ["chest", "Pecho"],
  ["hips", "Cadera"],
  ["arm", "Brazo"],
  ["thigh", "Muslo"],
  ["calf", "Pantorrilla"],
];
const VIEWS = {
  front: "Frontal",
  side: "Lateral",
  back: "Posterior",
  other: "Otra",
};
const PAIN_AREAS = {
  cuello: "Cuello",
  hombro: "Hombro",
  codo: "Codo",
  muneca: "Muñeca",
  espalda: "Espalda",
  cadera: "Cadera",
  rodilla: "Rodilla",
  tobillo: "Tobillo",
  otro: "Otro",
};
const READY = {
  ready: "Listo para entrenar",
  adjust: "Conviene ajustar",
  recover: "Requiere recuperación",
};
export const followUpReadinessLabel = (record) => READY[record.readinessState];
export const followUpMeasurementHighlight = (record) => {
  const measure = MEASURES.find(([key]) => record.values?.[key] != null);
  return measure ? `${measure[1]} · ${number(record.values[measure[0]], " cm")}` : "";
};
const TITLES = {
  checkIns: "Check-in",
  weights: "Peso",
  measurements: "Medidas",
  photos: "Fotos de progreso",
  assessments: "Evaluación final",
};
const GOALS = { yes: "Sí", partly: "Parcialmente", no: "No" };
const typeLabels = {
  checkIns: ["check-in", "check-ins"],
  weights: ["pesaje", "pesajes"],
  measurements: ["registro de medidas", "registros de medidas"],
  photos: ["foto compartida", "fotos compartidas"],
  assessments: ["evaluación", "evaluaciones"],
};
export const followUpCountLabel = (type, count) =>
  `${count} ${typeLabels[type][count === 1 ? 0 : 1]}`;
export const followUpAssessmentPlan = (record, plans = []) =>
  record.planName || plans.find(
    (plan) => String(plan._id || plan.id) === String(record.planId),
  )?.name;
export const followUpPhotoView = (record) => VIEWS[record.view] || "Otra vista";
const keyDate = (record) =>
  String(record.dateKey || record.date || "").slice(0, 10);
const recordKey = (record, index) =>
  String(record._id || record.id || `${keyDate(record)}-${index}`);
const formatDate = (value) => {
  const date = new Date(`${String(value || "").slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? "Sin fecha"
    : new Intl.DateTimeFormat("es-BO", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
};
const number = (value, unit = "") =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? "—"
    : `${Number(value).toLocaleString("es-BO", { maximumFractionDigits: 2 })}${unit}`;
const score = (value, max = 5) =>
  value == null ? "—" : `${number(value)} / ${max}`;

function SharedPhoto({ photo, large = false }) {
  const id = photo._id || photo.id;
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const query = useQuery({
    queryKey: ["coach-follow-up-photo", String(id), large],
    queryFn: () =>
      api.getPhotoContent(
        `/api/photos/${id}/content`,
        large ? { width: 1200 } : { width: 160, height: 160 },
      ),
    enabled: Boolean(id) && photo.contentStatus !== "missing",
    staleTime: 5 * 60_000,
    retry: false,
  });
  useEffect(() => {
    if (!query.data) return;
    const url = URL.createObjectURL(query.data);
    let active = true;
    Promise.resolve().then(() => {
      if (active) setSource(url);
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [query.data]);
  if (!source || query.isError || failed || photo.contentStatus === "missing") {
    return (
      <span className={`followup-photo-placeholder ${large ? "is-large" : ""}`}>
        {id && !failed && !query.isError && photo.contentStatus !== "missing"
          ? "Cargando…"
          : "Imagen no disponible"}
      </span>
    );
  }
  return (
    <img
      className={large ? "followup-photo-large" : "followup-photo-thumb"}
      src={source}
      alt={`Vista ${VIEWS[photo.view]?.toLowerCase() || "corporal"} del ${formatDate(keyDate(photo))}`}
      onError={() => setFailed(true)}
    />
  );
}

function RecordDetails({ type, record, plans }) {
  let fields = [];
  if (type === "checkIns")
    fields = [
      ["Estado", READY[record.readinessState] || "Sin estado"],
      ["Bienestar", score(record.readinessScore, 100)],
      ["Sueño", score(record.sleep)],
      ["Energía", score(record.energy)],
      ["Estrés", score(record.stress)],
      ["Carga muscular", score(record.soreness)],
      ["Motivación", score(record.motivation)],
      ["Dolor articular", score(record.jointPain)],
      [
        "Zonas de molestia",
        record.painAreas?.length
          ? record.painAreas.map((area) => PAIN_AREAS[area] || area).join(", ")
          : "Sin zonas indicadas",
      ],
      ["Notas", record.notes || "Sin notas"],
    ];
  if (type === "weights")
    fields = [
      ["Peso", number(record.weightKg, " kg")],
      ["Registrado por", record.source === "coach" ? "Coach" : "Atleta"],
      ["Nota", record.note || "Sin nota"],
    ];
  if (type === "measurements")
    fields = [
      ...MEASURES.map(([key, label]) => [
        label,
        number(record.values?.[key], " cm"),
      ]),
      ["Notas", record.notes || "Sin notas"],
    ];
  if (type === "assessments")
    fields = [
      [
        "Planificación",
        followUpAssessmentPlan(record, plans) || "Planificación anterior",
      ],
      ["Progreso percibido", score(record.answers?.progress)],
      [
        "Objetivo alcanzado",
        GOALS[record.answers?.goalReached] || "Sin respuesta",
      ],
      [
        "Cambio de disponibilidad",
        record.answers?.availabilityChanged === true
          ? "Sí"
          : record.answers?.availabilityChanged === false
            ? "No"
            : "Sin respuesta",
      ],
      ["Molestias o dolor", record.answers?.pain || "Sin molestias indicadas"],
      ["Comentario del atleta", record.answers?.feedback || "Sin comentario"],
    ];
  return (
    <dl className="followup-record-fields">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CoachFollowUpDetail({
  type,
  overview,
  latestCheckIn,
  initialRecordId = "",
  onClose,
}) {
  const source = overview.followUpRecords || {};
  const fallback =
    type === "checkIns"
      ? latestCheckIn
      : type === "assessments"
        ? source.latestAssessment
        : type === "measurements"
          ? source.latestMeasurement
          : null;
  const recentRecords = [
    ...(source[type]?.length ? source[type] : fallback ? [fallback] : []),
  ].sort((a, b) => keyDate(b).localeCompare(keyDate(a)));
  const athleteId = overview.athlete?.id || overview.athlete?._id;
  const [compact, setCompact] = useState(() => window.matchMedia?.("(max-width: 767px)")?.matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const update = () => setCompact(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [recordId, setRecordId] = useState(initialRecordId);
  const [expanded, setExpanded] = useState(initialRecordId);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const history = useQuery({
    queryKey: ["coach-follow-up-history", athleteId, type, from, to, page, recordId],
    queryFn: async ({ signal }) => {
      const response = await api.getCoachFollowUpHistory(athleteId, type, {
        page, ...(from && { from }), ...(to && { to }), ...(recordId && { recordId }),
      }, { signal });
      if (!Array.isArray(response?.items) || !Number.isFinite(response?.total)) {
        throw new Error("No se pudieron cargar los registros.");
      }
      return response;
    },
    enabled: Boolean(athleteId),
    retry: false,
  });
  const records = history.data?.items || (athleteId ? [] : recentRecords);
  const totalCount = history.data?.total ?? records.length;
  const pageSize = history.data?.limit > 0 ? history.data.limit : PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = page;
  const visible = athleteId ? records : records.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const title = TITLES[type];
  const changeRange = (setter, value) => {
    setter(value);
    setPage(1);
    setExpanded("");
    setRecordId("");
  };
  const columns = {
    checkIns: ["Fecha", "Bienestar", "Sueño", "Energía", "Estrés"],
    weights: ["Fecha", "Peso", "Variación", "Registro"],
    measurements: ["Fecha", ...MEASURES.map(([, label]) => label)],
    photos: ["Foto", "Fecha", "Vista", "Nota"],
    assessments: ["Fecha", "Planificación", "Progreso", "Objetivo"],
  }[type];
  const rowCells = (record) => {
    const date = formatDate(keyDate(record));
    if (type === "checkIns")
      return [
        date,
        score(record.readinessScore, 100),
        score(record.sleep),
        score(record.energy),
        score(record.stress),
      ];
    if (type === "weights") {
      const previous = records[records.indexOf(record) + 1];
      const previousWeight = record.previousWeightKg === undefined ? previous?.weightKg : record.previousWeightKg;
      const change =
        record.weightKg != null && previousWeight != null
          ? Math.round((Number(record.weightKg) - Number(previousWeight)) * 100) / 100
          : null;
      return [
        date,
        number(record.weightKg, " kg"),
        change == null
          ? "—"
          : `${change > 0 ? "+" : ""}${number(change, " kg")}`,
        record.source === "coach" ? "Coach" : "Atleta",
      ];
    }
    if (type === "measurements")
      return [
        date,
        ...MEASURES.map(([key]) => number(record.values?.[key], " cm")),
      ];
    if (type === "photos")
      return [
        <SharedPhoto key={record._id || record.id} photo={record} />,
        date,
        followUpPhotoView(record),
        record.label || "Sin nota",
      ];
    return [
      date,
      followUpAssessmentPlan(record, overview.plans) || "Planificación anterior",
      score(record.answers?.progress),
      GOALS[record.answers?.goalReached] || "Sin respuesta",
    ];
  };
  return (
    <Modal
      title={title}
      subtitle={overview.athlete?.name}
      onClose={onClose}
      mobilePage
      portal
      contentClassName="followup-detail-content"
    >
      <section
        className="followup-detail"
        aria-label={`Detalle de ${title.toLowerCase()}`}
      >
        {selectedPhoto ? (
          <div className="followup-photo-viewer">
            <button
              type="button"
              className="followup-detail-link"
              onClick={() => setSelectedPhoto(null)}
            >
              <ArrowLeft size={16} /> Volver a registros
            </button>
            <SharedPhoto
              key={recordKey(selectedPhoto, 0)}
              photo={selectedPhoto}
              large
            />
            <dl className="followup-record-fields">
              <div>
                <dt>Fecha</dt>
                <dd>{formatDate(keyDate(selectedPhoto))}</dd>
              </div>
              <div>
                <dt>Vista</dt>
                <dd>{followUpPhotoView(selectedPhoto)}</dd>
              </div>
              <div>
                <dt>Nota del atleta</dt>
                <dd>{selectedPhoto.label || "Sin nota"}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <>
            {recordId && (
              <button type="button" className="followup-detail-link" onClick={() => changeRange(setRecordId, "")}>
                Ver todo el historial
              </button>
            )}
            <div className="followup-detail-summary">
              <span aria-live="polite">
                {(history.isFetching && !history.data) || history.isError
                  ? "Historial"
                  : followUpCountLabel(type, totalCount)}
              </span>
              <details className="followup-filter-disclosure">
                <summary>
                  Filtrar registros
                  {from || to ? <span>Fechas aplicadas</span> : null}
                  <ChevronDown size={15} aria-hidden="true" />
                </summary>
                <div className="followup-detail-filters">
                  <label>
                    Desde
                    <input
                      type="date"
                      value={from}
                      max={to || undefined}
                      onChange={(event) => changeRange(setFrom, event.target.value)}
                    />
                  </label>
                  <label>
                    Hasta
                    <input
                      type="date"
                      value={to}
                      min={from || undefined}
                      onChange={(event) => changeRange(setTo, event.target.value)}
                    />
                  </label>
                  {(from || to) && (
                    <button
                      type="button"
                      className="followup-detail-link"
                      onClick={() => {
                        setFrom("");
                        changeRange(setTo, "");
                      }}
                    >
                      Quitar filtros
                    </button>
                  )}
                </div>
              </details>
            </div>
            {history.isFetching && !history.data ? (
              <p role="status" className="followup-detail-hint">Cargando registros…</p>
            ) : history.isError ? (
              <div className="followup-detail-empty">
                <p role="alert">{history.error.message || "No se pudieron cargar los registros."}</p>
                <button type="button" className="followup-detail-link" onClick={() => history.refetch()}>Reintentar</button>
              </div>
            ) : !visible.length ? (
              <div className="followup-detail-empty">
                <h4>{recordId ? "El registro ya no está disponible" : from || to ? "No hay registros en estas fechas" : "Todavía no hay registros"}</h4>
                {!recordId && <p>{from || to ? "Prueba con otro intervalo de fechas." : "Los registros que comparta el alumno aparecerán aquí."}</p>}
                {page > 1 && totalCount > 0 && (
                  <button type="button" className="followup-detail-link" onClick={() => setPage(1)}>
                    Volver a la primera página
                  </button>
                )}
              </div>
            ) : (
              <>
                {compact ? <ul className="space-y-2" aria-label={`Registros de ${title.toLowerCase()}`}>
                  {visible.map((record, index) => {
                    const id = recordKey(record, index);
                    const open = expanded === id;
                    const cells = rowCells(record);
                    const measures = type === "measurements"
                      ? MEASURES.filter(([key]) => record.values?.[key] != null).slice(0, 2)
                        .map(([key, label]) => `${label} ${number(record.values[key], " cm")}`)
                      : [];
                    const primary = type === "photos" ? cells[2] : type === "measurements" ? measures[0] || "—" : cells[1];
                    const secondary = {
                      measurements: measures[1],
                      assessments: cells[2] === "—" ? "" : `Progreso ${cells[2]}`,
                      checkIns: READY[record.readinessState],
                      weights: cells[2] === "—" ? "" : `${cells[2]} respecto al anterior`,
                      photos: record.label,
                    }[type];
                    return (
                      <li key={id} className="followup-detail-list-row">
                        <button
                          type="button"
                          className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left"
                          aria-label={`${type === "photos" ? "Ampliar foto" : "Ver registro"} del ${formatDate(keyDate(record))}`}
                          aria-expanded={type === "photos" ? undefined : open}
                          onClick={() => type === "photos" ? setSelectedPhoto(record) : setExpanded(open ? "" : id)}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            {type === "photos" && cells[0]}
                            <span className="grid min-w-0 gap-0.5">
                              <small className="text-[color:var(--text-muted)]">{formatDate(keyDate(record))}</small>
                              <strong className="break-words text-sm">{primary}</strong>
                              {secondary && <small className="line-clamp-2 break-words text-[color:var(--text-muted)]">{secondary}</small>}
                            </span>
                          </span>
                          {type === "photos" ? <ArrowUpRight size={17} /> : <ChevronDown size={17} className={open ? "rotate-180" : ""} />}
                        </button>
                        {open && (
                          <div className="border-t border-[color:var(--border)] p-3">
                            <RecordDetails type={type} record={record} plans={overview.plans || []} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul> : <div
                  className="followup-detail-table"
                  role="region"
                  aria-label={`Tabla de ${title.toLowerCase()}`}
                  tabIndex={0}
                >
                  <table>
                    <caption className="sr-only">
                      Historial de {title.toLowerCase()}
                    </caption>
                    <thead>
                      <tr>
                        {columns.map((column) => (
                          <th scope="col" key={column}>
                            {column}
                          </th>
                        ))}
                        <th scope="col">
                          <span className="sr-only">Abrir registro</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((record, index) => {
                        const id = recordKey(record, index);
                        const open = expanded === id;
                        return (
                          <Fragment key={id}>
                            <tr className={open ? "is-expanded" : ""}>
                              {rowCells(record).map((value, cellIndex) => (
                                <td key={cellIndex}>{value}</td>
                              ))}
                              <td>
                                <button
                                  type="button"
                                  className="followup-detail-row-action"
                                  aria-label={`${type === "photos" ? "Ampliar foto" : "Ver registro"} del ${formatDate(keyDate(record))}`}
                                  aria-expanded={
                                    type === "photos" ? undefined : open
                                  }
                                  onClick={() =>
                                    type === "photos"
                                      ? setSelectedPhoto(record)
                                      : setExpanded(open ? "" : id)
                                  }
                                >
                                  {type === "photos" ? (
                                    <ArrowUpRight size={17} />
                                  ) : (
                                    <ChevronDown
                                      size={17}
                                      className={open ? "is-open" : ""}
                                    />
                                  )}
                                </button>
                              </td>
                            </tr>
                            {open && (
                              <tr className="followup-detail-expanded">
                                <td colSpan={columns.length + 1}>
                                  <RecordDetails
                                    type={type}
                                    record={record}
                                    plans={overview.plans || []}
                                  />
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>}
                {totalCount > PAGE_SIZE && <footer className="followup-detail-pagination">
                  <span>
                    {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, totalCount)} de{" "}
                    {totalCount}
                  </span>
                  <div>
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      aria-label="Registros anteriores de la lista"
                      onClick={() => {
                        setPage(currentPage - 1);
                        setExpanded("");
                      }}
                    >
                      <ChevronLeft size={17} />
                    </button>
                    <button
                      type="button"
                    disabled={currentPage >= pages}
                      aria-label="Más registros"
                      onClick={() => {
                        setPage(currentPage + 1);
                        setExpanded("");
                      }}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </footer>}
              </>
            )}
          </>
        )}
      </section>
    </Modal>
  );
}
