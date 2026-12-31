using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Text;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class Workbench : Form {
    const string Home="https://dianheng.invalid/index.html";
    static string dir=AppDomain.CurrentDomain.BaseDirectory;
    static string profile;
    static string test;
    static Store store;
    WebView2 web=new WebView2();
    [STAThread] static int Main(string[] args){
        test=args.Length==2 && (args[0]=="--write-test"||args[0]=="--read-test") ? args[0] : null;
        try{
            Application.EnableVisualStyles();
            profile=test==null?Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Dianheng"):
                Path.Combine(Path.GetTempPath(),"DH-"+Guid.Parse(args[1]).ToString());
            Directory.CreateDirectory(profile);
            string file=Path.Combine(profile,"reference.js");
            string data=File.Exists(file)&&test==null?File.ReadAllText(file):"";
            if(test==null && File.Exists(file) && data.Length==0) throw new Exception("参考快照为空");
            string key="demo";
            if(data.Length>0)using(var hash=SHA256.Create())
                key=BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(data))).Replace("-","");
            using(var guard=new FileStream(Path.Combine(profile,"session.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
                store=new Store(Path.Combine(profile,key+".sqlite"),data);
                using(var app=new Workbench()) Application.Run(app);
                store.Close();
            }
        }catch(Exception e){Fail(e.Message);}
        return Environment.ExitCode;
    }
    static void Fail(string msg){
        Environment.ExitCode=1;
        if(test==null)MessageBox.Show(msg+"\n请检查电衡是否已打开、本地数据目录及 WebView2 运行时。","电衡启动失败");
        else File.WriteAllText(Path.Combine(profile,"error.txt"),msg);
    }
    [DllImport("user32.dll")]
    static extern uint GetDpiForWindow(IntPtr hwnd);
    static Size Fit(Rectangle area,double scale,int w,int h){
        return new Size(Math.Min(area.Width,(int)Math.Round(w*scale)),
                        Math.Min(area.Height,(int)Math.Round(h*scale)));
    }
    protected override void WndProc(ref Message message){
        if(message.Msg==0x02E0){ // WM_DPICHANGED recommends new physical bounds.
            var edges=new int[4];
            Marshal.Copy(message.LParam,edges,0,4);
            var rect=Rectangle.FromLTRB(edges[0],edges[1],edges[2],edges[3]);
            var area=Screen.FromRectangle(rect).WorkingArea;
            MinimumSize=Fit(area,(message.WParam.ToInt64()&65535)/96.0,560,400);
            if(WindowState==FormWindowState.Normal){
                var size=Fit(area,1,rect.Width,rect.Height);
                Bounds=new Rectangle(Math.Max(area.Left,Math.Min(rect.Left,area.Right-size.Width)),
                    Math.Max(area.Top,Math.Min(rect.Top,area.Bottom-size.Height)),size.Width,size.Height);
            }
            return;
        }
        base.WndProc(ref message);
    }
    Workbench(){
        Text="电衡 V1.1  ·  广西售电工作台     /     "+(store.Reference()==""?"合成演示数据":"本机参考快照");
        Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode=AutoScaleMode.None;
        StartPosition=FormStartPosition.Manual;
        var area=Screen.FromPoint(Cursor.Position).WorkingArea;
        Location=area.Location;
        double scale=GetDpiForWindow(Handle)/96.0;
        MinimumSize=Fit(area,scale,560,400);
        bool maximize=area.Width<=1440*scale || area.Height<=930*scale;
        Size=Fit(area,scale,1440,930);
        if(maximize && test==null)
            Size=new Size((int)(Width*.9),(int)(Height*.9));
        Location=new Point(area.Left+(area.Width-Width)/2,area.Top+(area.Height-Height)/2);
        if(test==null && maximize)WindowState=FormWindowState.Maximized;
        if(test!=null){Opacity=0;ShowInTaskbar=false;Environment.ExitCode=2;}
        web.Dock=DockStyle.Fill;
        Controls.Add(web);
        Shown+=Start;
    }
    async void Start(object sender,EventArgs args){
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"WebView"));
            await web.EnsureCoreWebView2Async(env);
            var core=web.CoreWebView2;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.SetVirtualHostNameToFolderMapping("dianheng.invalid",Path.Combine(dir,"ui"),CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=Home;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.DownloadStarting+=(s,e)=>{if(!e.DownloadOperation.Uri.StartsWith("blob:https://dianheng.invalid/")) e.Cancel=true;};
            core.AddHostObjectToScript("records",store);
            core.AddHostObjectToScript("screen",new ScreenLink(test!=null,profile));
            core.WebMessageReceived+=async (s,e)=>{
                string msg=e.TryGetWebMessageAsString();
                if(test!=null && msg.StartsWith("navMouse:")){
                    var f=msg.Split(':');
                    string kind=f[1]=="down"?"mousePressed":f[1]=="up"?"mouseReleased":"mouseMoved";
                    string input="{\"type\":\""+kind+"\",\"x\":"+int.Parse(f[2])+",\"y\":"+int.Parse(f[3])+
                        ",\"button\":\"left\",\"buttons\":"+(f[1]=="up"?0:1)+",\"clickCount\":1}";
                    await core.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",input);
                    core.PostWebMessageAsString("mouse");
                    return;
                }
                if(test!=null && msg.StartsWith("viewport:")){
                    var fields=msg.Split(':');
                    int w=int.Parse(fields[1]),h=int.Parse(fields[2]),dpi=int.Parse(fields[3]);
                    string metrics="{\"mobile\":false,\"width\":"+w+",\"height\":"+h+
                        ",\"deviceScaleFactor\":"+(dpi/100.0).ToString(System.Globalization.CultureInfo.InvariantCulture)+"}";
                    await core.CallDevToolsProtocolMethodAsync("Emulation.setDeviceMetricsOverride",metrics);
                    core.PostWebMessageAsString("resized");
                    return;
                }
                if(test!=null && (msg=="capture"||msg=="cost"||msg=="overview"||msg=="detail"||msg=="forecast"||msg=="actual"||msg=="narrow"||msg=="monthly"||msg=="green"||msg=="editor"||msg=="summary")){
                    using(var file=File.Create(Path.Combine(profile,msg=="capture"?"preview.png":msg+".png")))
                        await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
                    core.PostWebMessageAsString("captured");
                    return;
                }
                if(msg=="ready" && test==null)return;
                if(msg=="pass" && test!=null)Environment.ExitCode=0;
                else Fail(msg);
                Close();
            };
            if(test!=null)await core.AddScriptToExecuteOnDocumentCreatedAsync("window.testMode='"+test+"'");
            core.Navigate(Home);
        }catch(Exception e){Fail(e.Message);Close();}
    }
}
