"use client";

import Link from "next/link.js";
import { DeletedItemTag } from "@/components/DeletedItemName";
import HelpIcon from "@/components/HelpIcon";
import { brutalChrome, listClass, rowStripe } from "@/lib/chrome";

const HELP = {
  attention: {
    label: "Help: Needs attention",
    text: "Stock that is low or out, and items still missing a unit, price, or vendor. Each line opens the place to fix it.",
  },
  batches: {
    label: "Help: Batches",
    text: "Runs you are making now, ones waiting to start, and ones you just finished.",
  },
  todos: {
    label: "Help: To do",
    text: "Setup steps that are still open, and things you make that do not have their steps yet.",
  },
  whatsNew: {
    label: "Help: What's new",
    text: "The latest notes about Upright. Open What's new to read the rest.",
  },
};

function DashCard({ cardId, title, tone, help, children }) {
  return (
    <section
      data-home-card={cardId}
      aria-labelledby={`home-${cardId}`}
      className={`home-card ${brutalChrome} bg-nv-paper`}
    >
      <header
        className={`flex items-center gap-1.5 border-b-brutal-xs border-black px-4 py-2 ${tone}`}
      >
        <h2 id={`home-${cardId}`} className="text-sm font-black uppercase tracking-wide">
          {title}
        </h2>
        <HelpIcon text={help.text} label={help.label} />
      </header>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

function Quiet({ children }) {
  return <p className="text-sm font-medium leading-relaxed">{children}</p>;
}

function MoreLink({ href, count, label }) {
  if (!count || !href) return null;
  return (
    <p className="mt-3 text-xs font-bold">
      <Link href={href} className="underline">
        {label} ({count} more)
      </Link>
    </p>
  );
}

function markClass(status) {
  if (status === "complete") return "bg-nv-green-dark";
  if (status === "in_progress") return "bg-nv-purple-dark";
  if (status === "skipped") return "bg-nv-grey";
  return "bg-nv-paper";
}

function BatchRow({ batch }) {
  const line = [batch.phase, batch.progress].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={batch.href} className="block py-2">
        <span className="block text-sm font-black leading-snug">
          {batch.title}
          {batch.itemDeleted ? <DeletedItemTag /> : null}
        </span>
        {batch.meta ? (
          <span className="mt-0.5 block text-xs font-medium text-nv-ink/70">{batch.meta}</span>
        ) : null}
        {line ? (
          <span className="mt-0.5 block text-xs font-semibold leading-snug">{line}</span>
        ) : null}
        {batch.marks.length > 0 ? (
          <span className="mt-1.5 flex gap-0.5" aria-hidden="true">
            {batch.marks.map((mark) => (
              <span
                key={mark.key}
                className={`h-1.5 flex-1 border border-black ${markClass(mark.status)}`}
              />
            ))}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function BatchGroup({ title, rows, moreHref }) {
  if (!rows.shown.length) return null;
  return (
    <div className="mt-3 first:mt-0">
      <h3 className="text-[10px] font-black uppercase tracking-wide text-nv-ink/55">{title}</h3>
      <ul className="mt-1 divide-y divide-black/10">
        {rows.shown.map((batch) => (
          <BatchRow key={batch.id} batch={batch} />
        ))}
      </ul>
      <MoreLink href={moreHref} count={rows.more} label="See production" />
    </div>
  );
}

function AttentionCard({ attention }) {
  return (
    <DashCard cardId="attention" title="Needs attention" tone="bg-nv-purple-dark" help={HELP.attention}>
      {attention.note ? <p className="mb-2 text-xs font-medium leading-relaxed">{attention.note}</p> : null}
      {attention.shown.length === 0 ? (
        <Quiet>{attention.empty}</Quiet>
      ) : (
        <ul className={`${listClass} -mx-4`}>
          {attention.shown.map((row, index) => (
            <li key={row.id} data-attention-id={row.id}>
              <Link
                href={row.href}
                className={`block px-4 py-2.5 hover:bg-nv-violet/15 ${rowStripe(index, "lavender")}`}
              >
                <span className="block text-sm font-black leading-snug">{row.name}</span>
                <span className="mt-0.5 block text-xs font-medium leading-snug text-nv-ink/75">
                  {row.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <MoreLink href={attention.moreHref} count={attention.more} label="See the rest" />
    </DashCard>
  );
}

function BatchesCard({ batches }) {
  const hasRows =
    batches.inProgress.shown.length + batches.queued.shown.length + batches.completed.shown.length > 0;
  return (
    <DashCard cardId="batches" title="Batches" tone="bg-nv-green-dark" help={HELP.batches}>
      {batches.empty ? <Quiet>{batches.empty}</Quiet> : null}
      {!batches.empty && !hasRows && batches.ready ? (
        <div>
          <Quiet>No batches yet. When you make something, it shows up here.</Quiet>
          <Link
            href="/batches?new=1"
            className="mt-3 inline-block border-brutal-xs border-black bg-nv-green-dark px-3 py-2 text-[10px] font-black uppercase tracking-wide"
          >
            Start a batch
          </Link>
        </div>
      ) : null}
      {hasRows ? (
        <>
          <BatchGroup title="In progress" rows={batches.inProgress} moreHref="/batches" />
          <BatchGroup title="Up next" rows={batches.queued} moreHref="/batches" />
          <BatchGroup title="Finished lately" rows={batches.completed} moreHref="/batches" />
        </>
      ) : null}
    </DashCard>
  );
}

function TodosCard({ todos }) {
  return (
    <DashCard cardId="todos" title="To do" tone="bg-nv-purple-dark" help={HELP.todos}>
      {todos.shown.length === 0 ? (
        <Quiet>{todos.empty}</Quiet>
      ) : (
        <ul className={`${listClass} -mx-4`}>
          {todos.shown.map((row, index) => (
            <li key={row.id}>
              <Link
                href={row.href}
                className={`block px-4 py-2.5 hover:bg-nv-violet/15 ${rowStripe(index, "lavender")}`}
              >
                <span className="block text-sm font-black leading-snug">{row.title}</span>
                <span className="mt-0.5 block text-xs font-medium leading-snug text-nv-ink/75">
                  {row.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <MoreLink href="/items" count={todos.more} label="See your items" />
    </DashCard>
  );
}

function WhatsNewCard({ note }) {
  if (!note) return null;
  const version = note.upcoming ? `Coming in v${note.version}` : `v${note.version}`;
  return (
    <DashCard cardId="whatsNew" title="What's new" tone="bg-nv-green-dark" help={HELP.whatsNew}>
      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-nv-ink/55">
        {version}
      </p>
      <h3 className="mt-1 text-base font-black leading-snug">{note.title}</h3>
      <div className="mt-2 space-y-2">
        {note.lines.map((line) => (
          <p key={line} className="line-clamp-3 text-sm font-medium leading-relaxed">
            {line}
          </p>
        ))}
      </div>
      <Link href={note.href} className="mt-3 inline-block text-xs font-bold underline">
        Read what&apos;s new
      </Link>
    </DashCard>
  );
}

export default function HomeBoard({ model }) {
  return (
    <>
      <AttentionCard attention={model.attention} />
      <BatchesCard batches={model.batches} />
      <TodosCard todos={model.todos} />
      <WhatsNewCard note={model.whatsNew} />
    </>
  );
}
