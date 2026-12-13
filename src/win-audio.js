// Windows: lista las salidas de audio y cambia la salida predeterminada
// (por ejemplo «Interfaz SPDIF (Sound Blaster X4)» para el cable óptico o
// «Altavoces (Sound Blaster X4)» para los jacks analógicos / Z906).
// Usa la interfaz IPolicyConfig de Windows (la misma que usa el panel «Sonido»)
// desde PowerShell, sin instalar nada. Lee también los canales del formato
// configurado (2 = estéreo, 6 = 5.1).
// © Sergio Moral. Todos los derechos reservados.
const { execFile } = require('child_process');

const CS = String.raw`
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
namespace TSL {
[StructLayout(LayoutKind.Sequential)] public struct PROPERTYKEY { public Guid fmtid; public int pid; }
[StructLayout(LayoutKind.Explicit)] public struct PROPVARIANT { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; [FieldOffset(8)] public int cb; [FieldOffset(16)] public IntPtr blob; }
[ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore { int GetCount(out int c); int GetAt(int i, out PROPERTYKEY k); int GetValue(ref PROPERTYKEY k, out PROPVARIANT v); int SetValue(ref PROPERTYKEY k, ref PROPVARIANT v); int Commit(); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); int OpenPropertyStore(int access, out IPropertyStore ps); int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); int GetState(out int s); }
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection { int GetCount(out int c); int Item(int i, out IMMDevice d); }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int flow, int mask, out IMMDeviceCollection c); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
[ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfig { int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j();
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role); }
[ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigClient {}
public static class Audio {
  static PROPERTYKEY Name = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
  static PROPERTYKEY Fmt = new PROPERTYKEY { fmtid = new Guid("f19f064d-082c-4e27-bc73-6882a1bb8e4c"), pid = 0 };
  public static string List() {
    var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDeviceCollection col; en.EnumAudioEndpoints(0, 1, out col);
    string def = ""; try { IMMDevice dd; en.GetDefaultAudioEndpoint(0, 1, out dd); dd.GetId(out def); } catch {}
    int n; col.GetCount(out n); var sb = new System.Text.StringBuilder("[");
    for (int i = 0; i < n; i++) { IMMDevice d; col.Item(i, out d); string id; d.GetId(out id); IPropertyStore ps; d.OpenPropertyStore(0, out ps);
      PROPVARIANT v; ps.GetValue(ref Name, out v); string name = Marshal.PtrToStringUni(v.p);
      int ch = 0; try { PROPVARIANT f; ps.GetValue(ref Fmt, out f); if (f.blob != IntPtr.Zero) ch = Marshal.ReadInt16(f.blob, 2); } catch {}
      if (i > 0) sb.Append(",");
      sb.Append("{\"id\":\"" + id.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\",\"name\":\"" + (name ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"") + "\",\"channels\":" + ch + ",\"default\":" + (id == def ? "true" : "false") + "}"); }
    return sb.Append("]").ToString();
  }
  public static void SetDefault(string id) { var pc = (IPolicyConfig)new PolicyConfigClient(); pc.SetDefaultEndpoint(id, 0); pc.SetDefaultEndpoint(id, 1); pc.SetDefaultEndpoint(id, 2); }
}}`;

function ps(script) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('Solo disponible en Windows'));
    const full = `$ErrorActionPreference='Stop'; Add-Type -TypeDefinition @'\n${CS}\n'@; ${script}`;
    const enc = Buffer.from(full, 'utf16le').toString('base64');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, timeout: 20000, maxBuffer: 1 << 20 }, (err, out, errOut) => {
      if (err) return reject(new Error((errOut || err.message).trim().split('\n')[0]));
      resolve(out.trim());
    });
  });
}

async function listOutputs() { return JSON.parse(await ps('[TSL.Audio]::List()') || '[]'); }
async function setDefault(id) {
  const safe = String(id).replace(/'/g, "''");
  await ps(`[TSL.Audio]::SetDefault('${safe}')`);
  return true;
}

// Perfiles de trabajo de Sergio (ver manuales del proyecto).
const PROFILES = {
  none: { label: 'No tocar la tarjeta de sonido', match: null, channels: 0 },
  optical: { label: 'Óptico → home cinema (Dolby Digital Live 5.1)', match: /spdif/i, channels: 6,
    steps: [
      'Cable óptico de la X4 al home cinema (entrada OPTICAL).',
      'Creative App › Reproducción › «Altavoces (salida)» en 5.1 Surround.',
      'Configuración de altavoces: rango completo, virtualización y redirección de bajos desmarcados; tipo «Personalizada».',
      'Creative App › Dispositivo › Mezclador › Salida óptica = «Stereo Mix» (no «SPDIF Passthrough»).',
      'Creative App › Dispositivo › Codificador = «Dolby Digital Live».',
      'Super X-Fi desactivado.',
    ] },
  z906: { label: 'Analógico → Logitech Z906 (3 jacks, 5.1)', match: /altavoces|speakers/i, channels: 6,
    steps: [
      'X4 FRONT → verde, REAR → negro, C/SUB → naranja del Z906. Z906 en INPUT 1 (6 canales directos).',
      'Creative App › Reproducción › «Altavoces (salida)» en 5.1 Surround.',
      'Configuración de altavoces: rango completo, virtualización y redirección de bajos desmarcados; tipo «Personalizada».',
      'Windows › Sonido › «Altavoces (Sound Blaster X4)» › Configurar › 5.1 envolvente.',
      'Dolby Digital Live no hace falta en analógico.',
    ] },
  stereo: { label: 'Estéreo (2 altavoces o equipo estéreo)', match: /altavoces|speakers/i, channels: 2,
    steps: ['Creative App › Reproducción › «Altavoces (salida)» en Estéreo (2.0).'] },
};
const pickDevice = (list, profile, prefer = /sound ?blaster|creative|x4/i) => {
  const p = PROFILES[profile]; if (!p?.match) return null;
  const cands = list.filter(d => p.match.test(d.name));
  return cands.find(d => prefer.test(d.name)) || cands[0] || null;
};

module.exports = { listOutputs, setDefault, PROFILES, pickDevice };
