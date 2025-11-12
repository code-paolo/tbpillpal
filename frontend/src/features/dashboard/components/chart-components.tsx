import React from "react";
import {
  ResponsiveContainer,
  PieChart as ReChartPieChart,
  Pie,
  LineChart as ReChartLineChart,
  Line,
  BarChart as ReChartBarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as ReChartTooltip,
  Legend,
  Cell,
  CartesianGrid,
  LabelList,
} from "recharts";
import {
  PieChartComponentProps,
  BarChartComponentProps,
  LineChartComponentProps,
} from "../types";

export const PieChartComponent = ({
  data,
  dataKey = "count",
  nameKey = "name",
  cx = "50%",
  cy = "50%",
  outerRadius = 80,
  innerRadius = 0,
  label = true,
  height = 300,
}) => {
  if (!data || data.length === 0) {
    return <div>No data available</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ReChartPieChart>
        <Pie
          data={data}
          cx={cx}
          cy={cy}
          labelLine={label}
          label={
            label
              ? ({ name, value, percent }) =>
                  `${name}: ${value} (${(percent * 100).toFixed(0)}%)`
              : undefined
          }
          outerRadius={outerRadius}
          innerRadius={innerRadius}
          dataKey={dataKey}
          nameKey={nameKey}
        >
          {data.map((entry, index) => (
            <Cell
              key={`cell-${index}`}
              fill={
                entry.color ||
                `#${Math.floor(Math.random() * 16777215).toString(16)}`
              }
            />
          ))}
        </Pie>
        <ReChartTooltip formatter={(value) => [`${value}`, dataKey]} />
      </ReChartPieChart>
    </ResponsiveContainer>
  );
};

export const BarChartComponent = ({
  data,
  dataKey,
  barKey,
  xAxisLabel,
  yAxisLabel,
  layout = "horizontal",
  height = 300,
  colors = ["#4791FF", "#37CFDC", "#FFC107", "#FF7A45", "#6C63FF"],
}) => {
  if (!data || data.length === 0) {
    return <div>No data available</div>;
  }

  const xAxisConfig: { dataKey?: string; type: "number" | "category" } =
    layout === "horizontal"
      ? { dataKey, type: "category" }
      : { type: "number" };

  const yAxisConfig: {
    dataKey?: string;
    type: "number" | "category";
    width?: number;
    tick?: object;
  } =
    layout === "vertical"
      ? { dataKey, type: "category", width: 100, tick: { fontSize: 10 } }
      : { type: "number" };

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ReChartBarChart
        data={data}
        layout={layout as "horizontal" | "vertical"}
        margin={{
          top: 20,
          right: 30,
          left: layout === "vertical" ? 40 : 20,
          bottom: 20,
        }}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis
          {...xAxisConfig}
          label={{ value: xAxisLabel, position: "insideBottom", offset: -5 }}
        />
        <YAxis
          {...yAxisConfig}
          label={{ value: yAxisLabel, angle: -90, position: "insideLeft" }}
        />
        <ReChartTooltip />
        <Legend />
        <Bar dataKey={barKey}>
          <LabelList
            dataKey={barKey}
            position={layout === "vertical" ? "right" : "top"}
            fontSize={10}
          />
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
          ))}
        </Bar>
      </ReChartBarChart>
    </ResponsiveContainer>
  );
};

export const LineChartComponent = ({
  data,
  xAxisKey,
  lineKey,
  xAxisFormatter,
  yAxisFormatter,
  tooltipFormatter,
  strokeColor = "#4791FF",
  height = 300,
}) => {
  if (!data || data.length === 0) {
    return <div>No data available</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ReChartLineChart
        data={data}
        margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey={xAxisKey} tickFormatter={xAxisFormatter} />
        <YAxis tickFormatter={yAxisFormatter} />
        <ReChartTooltip formatter={tooltipFormatter} />
        <Legend />
        <Line
          type="monotone"
          dataKey={lineKey}
          stroke={strokeColor}
          strokeWidth={2}
          activeDot={{ r: 8 }}
        />
      </ReChartLineChart>
    </ResponsiveContainer>
  );
};
