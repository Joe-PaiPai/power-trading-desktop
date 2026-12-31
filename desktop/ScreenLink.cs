using System;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;

[ComVisible(true), ClassInterface(ClassInterfaceType.AutoDual)]
public sealed class ScreenLink {
    readonly bool testing;
    internal ScreenLink(bool test){testing=test;}
    // Only fixed-port encrypted device frames to a private IPv4 address.
    public void Send(string host,string payload){
        IPAddress ip;
        if(!IPAddress.TryParse(host,out ip)||ip.AddressFamily!=AddressFamily.InterNetwork||ip.ToString()!=host)
            throw new ArgumentException("IPv4");
        byte[] a=ip.GetAddressBytes();
        bool local=a[0]==10 || (a[0]==192&&a[1]==168) || (a[0]==172&&a[1]>=16&&a[1]<=31);
        if(testing ? !ip.Equals(IPAddress.Loopback) : !local)throw new ArgumentException("LAN only");
        var frame=Convert.FromBase64String(payload);
        if(frame.Length<36||frame.Length>1400)throw new ArgumentException("Frame size");
        using(var client=new UdpClient(AddressFamily.InterNetwork)){
            client.Send(frame,frame.Length,new IPEndPoint(ip,42832));
        }
    }
}
