using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;

[ComVisible(true), ClassInterface(ClassInterfaceType.AutoDual)]
public sealed class ScreenLink {
    readonly bool testing;
    readonly string file;
    UdpClient probe;
    internal ScreenLink(bool test,string profile){
        testing=test;
        file=Path.Combine(profile,"Device","screen.dat");
    }
    public void Remember(string host,string key){
        Address(host);
        if(!System.Text.RegularExpressions.Regex.IsMatch(key,@"\A[0-9a-fA-F]{64}\z"))throw new ArgumentException("Key");
        var bytes=ProtectedData.Protect(Encoding.ASCII.GetBytes(host+"|"+key),null,DataProtectionScope.CurrentUser);
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        string temp=file+".tmp";
        File.WriteAllBytes(temp,bytes);
        if(File.Exists(file))File.Replace(temp,file,null);
        else File.Move(temp,file);
    }
    public string Recall(){
        if(!File.Exists(file))return "";
        return Encoding.ASCII.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser));
    }
    public void Forget(){
        File.Delete(file);
        if(File.Exists(file+".tmp"))File.Delete(file+".tmp");
    }
    // Connected UDP filters replies by source. Poll without blocking the WebView thread.
    public void CancelProbe(){
        if(probe!=null){probe.Close();probe=null;}
    }
    public void Probe(string host,string payload){
        CancelProbe();
        var ip=Address(host);
        var frame=Convert.FromBase64String(payload);
        if(frame.Length!=52)throw new ArgumentException("Probe size");
        probe=new UdpClient(AddressFamily.InterNetwork);
        probe.Connect(ip,42832);
        probe.Send(frame,frame.Length);
    }
    public string Poll(){
        if(probe==null || probe.Available==0)return "";
        IPEndPoint sender=null;
        var reply=probe.Receive(ref sender);
        return reply.Length==53?Convert.ToBase64String(reply):"";
    }
    // Only fixed-port encrypted device frames to a private IPv4 address.
    IPAddress Address(string host){
        IPAddress ip;
        if(!IPAddress.TryParse(host,out ip)||ip.AddressFamily!=AddressFamily.InterNetwork||ip.ToString()!=host)
            throw new ArgumentException("IPv4");
        byte[] a=ip.GetAddressBytes();
        bool local=a[0]==10 || (a[0]==192&&a[1]==168) || (a[0]==172&&a[1]>=16&&a[1]<=31);
        if(testing ? !ip.Equals(IPAddress.Loopback) : !local)throw new ArgumentException("LAN only");
        return ip;
    }
    public void Send(string host,string payload){
        var ip=Address(host);
        var frame=Convert.FromBase64String(payload);
        if(frame.Length<36||frame.Length>1400)throw new ArgumentException("Frame size");
        using(var client=new UdpClient(AddressFamily.InterNetwork)){
            client.Send(frame,frame.Length,new IPEndPoint(ip,42832));
        }
    }
}
