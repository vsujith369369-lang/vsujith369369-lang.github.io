export function calculateOee(availability, performance, quality) {
  const factors = [availability, performance, quality];
  if (!factors.every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
    throw new RangeError("OEE factor inputs must be percentages from 0 to 100.");
  }
  return availability * performance * quality / 10000;
}

export function calculatePareto(entries) {
  const sorted = entries
    .map(({ label, minutes }) => ({ label, minutes: Number(minutes) }))
    .sort((a, b) => b.minutes - a.minutes);
  if (sorted.some(({ minutes }) => !Number.isFinite(minutes) || minutes < 0)) {
    throw new RangeError("Downtime values must be finite and non-negative.");
  }
  const total = sorted.reduce((sum, { minutes }) => sum + minutes, 0);
  let running = 0;
  const items = sorted.map((item) => {
    running += item.minutes;
    return {
      ...item,
      share: total ? item.minutes / total * 100 : 0,
      cumulative: total ? running / total * 100 : 0,
    };
  });
  return { total, items };
}

export function calculateBottleneck(stations) {
  if (!stations.length || stations.some(({ seconds }) => !Number.isFinite(seconds) || seconds <= 0)) {
    throw new RangeError("Every station must have a positive, finite cycle time.");
  }
  const station = stations.reduce((slowest, current) => current.seconds > slowest.seconds ? current : slowest);
  return { ...station, unitsPerHour: 3600 / station.seconds };
}

export function calculateLineBalance(availableMinutes, demand, taskTimes) {
  if (!Number.isFinite(availableMinutes) || availableMinutes <= 0 ||
      !Number.isFinite(demand) || demand <= 0 ||
      !taskTimes.length || taskTimes.some((seconds) => !Number.isFinite(seconds) || seconds < 0)) {
    throw new RangeError("Available time and demand must be positive; task times must be finite and non-negative.");
  }
  const availableSeconds = availableMinutes * 60;
  const workContent = taskTimes.reduce((sum, seconds) => sum + seconds, 0);
  const taktSeconds = availableSeconds / demand;
  const minimumStations = Math.max(1, Math.ceil(workContent / taktSeconds));
  return {
    availableSeconds,
    workContent,
    taktSeconds,
    minimumStations,
    efficiency: workContent / (minimumStations * taktSeconds) * 100,
  };
}

export function calculateInventory(demand, orderCost, holdingCost, leadTimeDays) {
  if (![demand, orderCost, holdingCost, leadTimeDays].every(Number.isFinite) ||
      demand < 0 || orderCost < 0 || holdingCost <= 0 || leadTimeDays < 0) {
    throw new RangeError("Demand, order cost and lead time must be non-negative; holding cost must be positive.");
  }
  const quantity = demand ? Math.sqrt((2 * demand * orderCost) / holdingCost) : 0;
  return {
    quantity,
    ordersPerYear: quantity ? demand / quantity : 0,
    reorderPoint: demand * leadTimeDays / 365,
  };
}
