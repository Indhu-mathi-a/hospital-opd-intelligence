export function getPatientStatusBadge(appointmentStatus, tokenStatus = '') {
  const appt = (appointmentStatus || '').toUpperCase();
  const tok = (tokenStatus || '').toUpperCase();

  if (appt === 'IN_CONSULTATION' || tok === 'IN_CONSULTATION') {
    return {
      label: 'Consultation in Progress',
      classes: 'border-blue-200 bg-blue-50 text-blue-800',
    };
  }
  if (tok === 'CALLED') {
    return {
      label: 'Doctor Called',
      classes: 'border-sky-200 bg-sky-50 text-sky-800',
    };
  }
  if (appt === 'CHECKED_IN' && tok === 'WAITING') {
    return {
      label: 'Checked In • Waiting',
      classes: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  if (appt === 'CHECKED_IN') {
    return {
      label: 'Checked In',
      classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (tok === 'WAITING' && appt !== 'BOOKED' && appt !== 'CONFIRMED') {
    return {
      label: 'Waiting',
      classes: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  if (appt === 'CONFIRMED') {
    return {
      label: 'Confirmed',
      classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (appt === 'BOOKED') {
    return {
      label: 'Upcoming',
      classes: 'border-blue-200 bg-blue-50 text-blue-800',
    };
  }
  if (appt === 'COMPLETED' || tok === 'COMPLETED') {
    return {
      label: 'Completed',
      classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (appt === 'CANCELLED' || tok === 'CANCELLED') {
    return {
      label: 'Cancelled',
      classes: 'border-rose-200 bg-rose-50 text-rose-800',
    };
  }
  if (appt === 'RESCHEDULED') {
    return {
      label: 'Rescheduled',
      classes: 'border-purple-200 bg-purple-50 text-purple-800',
    };
  }
  if (appt === 'NO_SHOW' || tok === 'NO_SHOW') {
    return {
      label: 'Missed (No-Show)',
      classes: 'border-slate-200 bg-slate-100 text-slate-700',
    };
  }
  return {
    label: appointmentStatus || 'Scheduled',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
  };
}
