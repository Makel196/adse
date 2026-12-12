export interface MonthlyBarPoint {
  monthKey: string;
  label: string;
  total: number;
  isCurrent: boolean;
}

export interface MonthlySavingsChartProps {
  points: MonthlyBarPoint[];
}
