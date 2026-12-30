using System;
using System.Runtime.InteropServices;
using System.Text;

[ComVisible(true), ClassInterface(ClassInterfaceType.AutoDual)]
public sealed class Store {
    const string Lib = "winsqlite3.dll";
    [DllImport(Lib, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int sqlite3_open16(string name, out IntPtr db);
    [DllImport(Lib)] static extern int sqlite3_close(IntPtr db);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    delegate int Row(IntPtr arg, int count, IntPtr values, IntPtr names);
    [DllImport(Lib, CharSet=CharSet.Ansi, ExactSpelling=true)]
    static extern int sqlite3_exec(IntPtr db,string sql,Row callback,IntPtr arg,IntPtr error);
    IntPtr db;
    readonly string source;
    internal Store(string path,string reference) {
        source=reference;
        if(sqlite3_open16(path,out db)!=0) throw new Exception("无法打开本地数据库");
        Run("CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
    }
    internal void Close(){sqlite3_close(db);}
    string Run(string sql){
        string result=null;
        Row read=delegate(IntPtr arg,int n,IntPtr values,IntPtr names){
            result=Marshal.PtrToStringAnsi(Marshal.ReadIntPtr(values));
            return 0;
        };
        int rc=sqlite3_exec(db,sql,read,IntPtr.Zero,IntPtr.Zero);
        if(rc!=0) throw new Exception("SQLite error "+rc);
        return result;
    }
    public string Reference(){return source;}
    static void Check(int id){if(id<0||id>2) throw new ArgumentException();}
    public string Read(int id){
        Check(id);
        string v=Run("SELECT value FROM records WHERE id="+id);
        return v==null?"":Encoding.UTF8.GetString(Convert.FromBase64String(v));
    }
    // SQL only contains checked integer slots and Base64, never raw user strings.
    static string Put(int id,string value){
        Check(id);
        return "INSERT OR REPLACE INTO records VALUES("+id+",'"+
            Convert.ToBase64String(Encoding.UTF8.GetBytes(value))+"');";
    }
    public void Write(int id,string value){Run(Put(id,value));}
    public void Restore(string prior,string batches,string plan){
        try{Run("BEGIN IMMEDIATE;"+Put(2,prior)+Put(1,batches)+Put(0,plan)+"COMMIT;");}
        catch{try{Run("ROLLBACK");}catch{} throw;}
    }
}
