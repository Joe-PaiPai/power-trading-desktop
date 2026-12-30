using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("电衡")]
[assembly: AssemblyProduct("电衡 · 广西售电工作台")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

class Launcher {
    [STAThread] static int Main(string[] args){
        var app=Assembly.GetExecutingAssembly();
        string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Dianheng","runtime",Guid.NewGuid().ToString("N"));
        bool testing=args.Length==2 && (args[0]=="--write-test" || args[0]=="--read-test");
        try{
            Directory.CreateDirectory(Path.Combine(folder,"ui"));
            foreach(string name in app.GetManifestResourceNames()){
                using(var source=app.GetManifestResourceStream(name))
                using(var file=new FileStream(Path.Combine(folder,name),FileMode.CreateNew,FileAccess.Write))
                    source.CopyTo(file);
            }
            var start=new ProcessStartInfo(Path.Combine(folder,"Dianheng.exe"));
            start.UseShellExecute=false;
            start.WorkingDirectory=folder;
            if(testing)start.Arguments=args[0]+" "+Guid.Parse(args[1]).ToString();
            using(var child=Process.Start(start)){
                child.WaitForExit();
                return child.ExitCode;
            }
        } catch(Exception e){
            if(!testing)MessageBox.Show(e.Message,"电衡启动失败");
            return 1;
        } finally {
            foreach(string name in app.GetManifestResourceNames()){
                try{File.Delete(Path.Combine(folder,name));}catch(IOException){}
            }
            try{Directory.Delete(Path.Combine(folder,"ui"));Directory.Delete(folder);}catch(IOException){}
        }
    }
}
