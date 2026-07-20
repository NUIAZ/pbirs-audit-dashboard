using Microsoft.Data.SqlClient;

namespace PbirsAudit.Server.Helpers
{
    /// <summary>
    /// Lightweight ADO.NET helper that maps result columns to POCO properties by name
    /// (case-insensitive, underscores ignored).
    /// </summary>
    public static class DbHelper
    {
        public static async Task<List<T>> QueryAsync<T>(string connectionString, string sql, Action<SqlCommand>? addParams = null) where T : new()
        {
            var results = new List<T>();

            using var conn = new SqlConnection(connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand(sql, conn);
            addParams?.Invoke(cmd);

            using var reader = await cmd.ExecuteReaderAsync();

            var props = typeof(T).GetProperties()
                .ToDictionary(p => Normalize(p.Name), p => p);

            while (await reader.ReadAsync())
            {
                var obj = new T();
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    if (reader.IsDBNull(i)) continue;
                    var colName = Normalize(reader.GetName(i));
                    if (!props.TryGetValue(colName, out var prop)) continue;

                    var value = reader.GetValue(i);
                    var targetType = Nullable.GetUnderlyingType(prop.PropertyType) ?? prop.PropertyType;

                    try
                    {
                        prop.SetValue(obj, Convert.ChangeType(value, targetType));
                    }
                    catch { }
                }
                results.Add(obj);
            }
            return results;
        }

        public static async Task<int> ExecuteScalarIntAsync(string connectionString, string sql, Action<SqlCommand>? addParams = null)
        {
            using var conn = new SqlConnection(connectionString);
            await conn.OpenAsync();
            using var cmd = new SqlCommand(sql, conn);
            addParams?.Invoke(cmd);
            var result = await cmd.ExecuteScalarAsync();
            return result == null || result == DBNull.Value ? 0 : Convert.ToInt32(result);
        }

        private static string Normalize(string name) =>
            name.Replace("_", "").ToUpperInvariant();
    }
}
