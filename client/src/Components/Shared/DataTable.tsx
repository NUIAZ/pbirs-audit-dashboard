import { flexRender, type Table } from '@tanstack/react-table';

interface DataTableProps<T> {
    table: Table<T>;
    loading: boolean;
    loadingMessage?: string;
    emptyMessage?: string;
    onRowDoubleClick?: (row: T) => void;
    rowClassName?: (row: T) => string | undefined;
}

function DataTable<T>({ table, loading, loadingMessage = 'Loading...', emptyMessage = 'No data found.', onRowDoubleClick, rowClassName }: DataTableProps<T>) {
    if (loading) {
        return (
            <div className="table-loading">
                <div className="spinner-border spinner-border-sm" role="status" />
                <span>{loadingMessage}</span>
            </div>
        );
    }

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
                                    onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                                    style={header.column.getCanSort() ? { cursor: 'pointer' } : undefined}
                                >
                                    {flexRender(header.column.columnDef.header, header.getContext())}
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
