'use client';

import '@/styles/calendar.css';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import type { EventContentArg } from '@fullcalendar/core';

function renderEvent(arg: EventContentArg) {
  const severity = arg.event.extendedProps.severity as string | null | undefined;
  return (
    <div className="min-w-0 px-1 py-0.5 text-xs leading-tight">
      <span className="block truncate font-medium">
        {severity ? '⚠ ' : ''}
        {arg.timeText && <span className="mr-1 font-normal opacity-70">{arg.timeText}</span>}
        {arg.event.title}
      </span>
    </div>
  );
}

function Legend() {
  const item = 'flex items-center gap-1.5';
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <span className={item}>
        <span className="size-3 rounded-sm bg-primary" /> Verified
      </span>
      <span className={item}>
        <span className="size-3 rounded-sm border border-dashed border-muted-foreground" /> Pending review
      </span>
      <span className={item}>
        <span className="h-3 w-1 rounded-sm bg-red-600" /> High
        <span className="ml-2 h-3 w-1 rounded-sm bg-amber-500" /> Medium
        <span className="ml-2 h-3 w-1 rounded-sm bg-yellow-400" /> Low conflict
      </span>
      <span className={item}>
        <span className="size-3 rounded-sm bg-red-500/20" /> Blackout
      </span>
    </div>
  );
}

export function CalendarView({ canCreate }: { canCreate: boolean }) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);

  // Phones get the list view, which reads better than a month grid.
  useEffect(() => {
    if (window.innerWidth < 768) ref.current?.getApi().changeView('listWeek');
  }, []);

  return (
    <div className="space-y-4">
      <Legend />
      <div className="rounded-lg border bg-card p-3 md:p-4">
        <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,listWeek',
          }}
          buttonText={{ today: 'Today', month: 'Month', week: 'Week', list: 'List' }}
          height="auto"
          firstDay={1}
          nowIndicator
          dayMaxEvents={3}
          eventDisplay="block"
          slotMinTime="07:00:00"
          slotMaxTime="22:00:00"
          eventTimeFormat={{ hour: 'numeric', minute: '2-digit', meridiem: 'short' }}
          eventContent={renderEvent}
          events={(info, success, failure) => {
            fetch(
              `/api/events?start=${encodeURIComponent(info.startStr)}&end=${encodeURIComponent(info.endStr)}`,
            )
              .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load events'))))
              .then((data) => success(data.events))
              .catch(failure);
          }}
          eventClick={(arg) => {
            if (arg.event.extendedProps.kind === 'block') return;
            arg.jsEvent.preventDefault();
            router.push(`/events/${arg.event.id}`);
          }}
          dateClick={canCreate ? (arg) => router.push(`/events/new?date=${arg.dateStr.slice(0, 10)}`) : undefined}
        />
      </div>
    </div>
  );
}
