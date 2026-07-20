/*
 * DataTable.tsx — Generic presentational table for TanStack Table instances.
 *
 * Used by ReportAdoption.tsx and RefreshHistory.tsx (both the main tables
 * and the per-report drilldown tables). The pages own all table *logic* —
 * they call useReactTable() with their column definitions, sorting state,
 * and pagination — and pass the resulting `table` instance here purely for
 * rendering. That split keeps this component free of any knowledge about
 * specific data shapes: it is generic over the row type <T>.
 *
 * Rendering states, in order of precedence:
 *   1. loading  → small inline spinner with a message.
 *   2. no rows  → empty-state box (the services return [] on error, so this
 *                 is also what a failed fetch looks like).
 *   3. data     → sortable table; sort indicators come straight from the
 *                 table instance's column state.
 */
import { flexRender, type Table } from '@tanstack/react-table';

interface DataTableProps<T> {
    /** Fully configured TanStack Table instance created by the calling page. */
    table: Table<T>;
    /** When true, only the loading indicator renders (no table at all). */
    loading: boolean;
    /** Text next to the loading spinner. */
    loadingMessage?: string;
    /** Text of the empty state when the table has zero rows. */
    emptyMessage?: string;
    /** If provided, rows become double-clickable (used for drilldowns) and get a pointer cursor + tooltip. */
    onRowDoubleClick?: (row: T) => void;
    /** Optional per-row CSS class, e.g. to highlight failed refreshes. Receives the original data object. */
    rowClassName?: (row: T) => string | undefined;
}

/**
 * Renders a TanStack Table instance as a styled, sortable HTML table with
 * built-in loading and empty states. Generic over the row type, so any page
 * can reuse it with its own data model.
 */
function DataTable<T>({ table, loading, loadingMessage = 'Loading...', emptyMessage = 'No data found.', onRowDoubleClick, rowClassName }: DataTableProps<T>) {
    if (loading) {
        return (
            <div className="table-loading">
                <div className="spinner-border spinner-border-sm" role="status" />
                <span>{loadingMessage}</span>
            </div>
        );
    }

    // Note: with pagination enabled on the table instance, this is only the
    // current page's rows — not the full data set.
    const rows = table.getRowModel().rows;
    if (rows.length === 0) {
        return <div className="table-empty"><i className="bi bi-inbox" /> {emptyMessage}</div>;
    }

    return (
        <div className="data-table-wrap">
            <table className="data-table zebra-table">
                <thead>
                    {table.getHeaderGroups().map(hg => (
                        <tr key={hg.id}>
                            {hg.headers.map(header => (
                                <th
                                    key={header.id}
                                    // Sortable columns toggle sort on click; non-sortable
                                    // ones get no handler and keep the default cursor.
                                    onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                                    style={header.column.getCanSort() ? { cursor: 'pointer' } : undefined}
                                >
                                    {/* flexRender supports both string headers and custom renderers. */}
                                    {flexRender(header.column.columnDef.header, header.getContext())}
                                    {/* Sort indicator: solid caret for the active direction,
                                        faded caret as an affordance on sortable-but-unsorted columns. */}
                                    {header.column.getIsSorted() === 'asc' && <i className="bi bi-caret-up-fill" style={{ marginLeft: 4, fontSize: '0.65rem' }} />}
                                    {header.column.getIsSorted() === 'desc' && <i className="bi bi-caret-down-fill" style={{ marginLeft: 4, fontSize: '0.65rem' }} />}
                                    {header.column.getCanSort() && !header.column.getIsSorted() && (
                                        <i className="bi bi-caret-down" style={{ marginLeft: 4, fontSize: '0.65rem', opacity: 0.3 }} />
                                    )}
                                </th>
                            ))}
                        </tr>
                    ))}
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.id}
                            // Callbacks receive row.original — the caller's own data
                            // object — not TanStack's row wrapper.
                            className={rowClassName ? rowClassName(row.original) : undefined}
                            onDoubleClick={onRowDoubleClick ? () => onRowDoubleClick(row.original) : undefined}
                            style={onRowDoubleClick ? { cursor: 'pointer' } : undefined}
                            title={onRowDoubleClick ? 'Double-click for detail' : undefined}
                        >
                            {row.getVisibleCells().map(cell => (
                                <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default DataTable;
