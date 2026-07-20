using Microsoft.Data.SqlClient;

namespace PbirsAudit.Server.Helpers
{
    /// <summary>
    /// Lightweight ADO.NET helper that maps result columns to POCO properties by name
    /// (case-insensitive, underscores ignored). It's a deliberate micro-alternative to a
    /// full ORM: the dashboard runs a handful of fixed, read-only queries, so a ~50-line
    /// reflection mapper keeps the dependency surface tiny. Callers pass parameter values
    /// through the <c>addParams</c> callback so every query stays parameterized (never
    /// string-concatenated with user input), which is what keeps the app safe from SQL
    /// injection.
    /// </summary>
    public static class DbHelper
    {
        /// <summary>
        /// Opens a connection, runs <paramref name="sql"/>, and materializes every result
        /// row into a new <typeparamref name="T"/> by matching column names to property
        /// names (via <see cref="Normalize"/>, so e.g. a column "avg_duration_sec" would
        /// match a property "AvgDurationSec").
        /// </summary>
        /// <typeparam name="T">A POCO with a parameterless constructor and settable properties.</typeparam>
        /// <param name="connectionString">Full SQL Server connection string for the ReportServer database.</param>
        /// <param name="sql">The SELECT statement to execute; placeholders like @Days must be bound via <paramref name="addParams"/>.</param>
        /// <param name="addParams">
        /// Optional callback that adds SqlParameters to the command. Using real parameters
        /// (rather than interpolating values into the SQL text) is what makes these queries
        /// SQL-injection safe.
        /// </param>
        /// <returns>One <typeparamref name="T"/> per result row, in result order.</returns>
        public static async Task<List<T>> QueryAsync<T>(string connectionString, string sql, Action<SqlCommand>? addParams = null) where T : new()
        {
            var results = new List<T>();

            // A fresh connection per call; SqlClient's built-in connection pooling makes
            // this cheap, and `using` guarantees it is returned to the pool even on error.
            using var conn = new SqlConnection(connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand(sql, conn);
            addParams?.Invoke(cmd);

            using var reader = await cmd.ExecuteReaderAsync();

            // Build a one-time lookup of the target type's properties keyed by normalized
            // name, so per-row mapping is a dictionary hit instead of repeated reflection.
            var props = typeof(T).GetProperties()
                .ToDictionary(p => Normalize(p.Name), p => p);

            while (await reader.ReadAsync())
            {
                var obj = new T();
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    // SQL NULLs leave the property at its default (null for nullable
                    // properties) rather than attempting a doomed conversion.
                    if (reader.IsDBNull(i)) continue;
                    var colName = Normalize(reader.GetName(i));
                    // Columns with no matching property are simply ignored — SELECTs may
                    // legitimately return more columns than the POCO models.
                    if (!props.TryGetValue(colName, out var prop)) continue;

                    var value = reader.GetValue(i);
                    // For nullable properties (int?, DateTime?), convert to the underlying
                    // type — Convert.ChangeType cannot target Nullable<T> directly.
                    var targetType = Nullable.GetUnderlyingType(prop.PropertyType) ?? prop.PropertyType;

                    try
                    {
                        prop.SetValue(obj, Convert.ChangeType(value, targetType));
                    }
                    catch { }   // an unconvertible column (type mismatch) leaves the
                                // property at its default rather than failing the whole row
                }
                results.Add(obj);
            }
            return results;
        }

        /// <summary>
        /// Runs a query expected to return a single scalar (e.g. SELECT COUNT(*)) and
        /// returns it as an int. A null/DBNull result (empty result set) maps to 0.
        /// Used by the Settings "test connection" probes.
        /// </summary>
        /// <param name="connectionString">Full SQL Server connection string.</param>
        /// <param name="sql">Scalar-producing SQL; parameters bound via <paramref name="addParams"/>.</param>
        /// <param name="addParams">Optional callback that adds SqlParameters (keeps queries injection-safe).</param>
        public static async Task<int> ExecuteScalarIntAsync(string connectionString, string sql, Action<SqlCommand>? addParams = null)
        {
            using var conn = new SqlConnection(connectionString);
            await conn.OpenAsync();
            using var cmd = new SqlCommand(sql, conn);
            addParams?.Invoke(cmd);
            var result = await cmd.ExecuteScalarAsync();
            return result == null || result == DBNull.Value ? 0 : Convert.ToInt32(result);
        }

        /// <summary>
        /// Canonical form used to match SQL column names to C# property names: strip
        /// underscores and uppercase, so "item_path", "ItemPath", and "ITEMPATH" all
        /// collide onto the same key.
        /// </summary>
        private static string Normalize(string name) =>
            name.Replace("_", "").ToUpperInvariant();
    }
}
