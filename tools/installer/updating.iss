; What Update now shows between MyNoX closing and the new version opening: a small dark window of
; MyNoX's own (its icon, the new version, a bar), instead of nothing. Both setups include it; it
; only shows when MyNoX itself runs them (/VERYSILENT /relaunch=1), so a setup started by hand
; keeps its wizard. The words are Inno Setup's own, in the setup's language.
;
; Before the setup's own [Files]: the icon is unpacked first (solid compression).

[Files]
Source: "{#Root}\tools\installer\icons\updating-*.bmp"; Flags: dontcopy

[Code]
const
  { MyNoX Island's dark colours, as Windows has them ($BBGGRR). }
  UpdBack = $00241E1B;
  UpdTrack = $00423A34;
  UpdBar = $00FFA16E;
  UpdText = $00F5F1EE;
  UpdQuiet = $00AEA49B;
  { DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND (Windows 11; Windows 10 says no). }
  UpdCorners = 33;
  UpdRound = 2;
  UpdWidth = 400;
  UpdHeight = 112;
  { The new MyNoX's window is waited for at most this long (ms). }
  UpdOpenWithin = 15000;

type
  { Windows' MSG, only handed on: room for the 64-bit one (48 bytes) in either setup. }
  TUpdMsg = record
    Room: array[0..15] of Longword;
  end;

var
  UpdForm: TSetupForm;
  UpdImage: TBitmapImage;
  UpdShown, UpdStep: Integer;

function DwmSetWindowAttribute(Wnd: HWND; Attribute: Cardinal; var Value: Integer; Size: Cardinal): Integer;
  external 'DwmSetWindowAttribute@dwmapi.dll stdcall delayload';
function IsWindowVisible(Wnd: HWND): Boolean;
  external 'IsWindowVisible@user32.dll stdcall';
function PeekMessage(var Msg: TUpdMsg; Wnd: HWND; First, Last, Remove: UINT): BOOL;
  external 'PeekMessageW@user32.dll stdcall';
function DispatchMessage(const Msg: TUpdMsg): Longint;
  external 'DispatchMessageW@user32.dll stdcall';

{ /relaunch=1 on the command line (MyNoX's Update now): start MyNoX again after installing. }
function Relaunch: Boolean;
begin
  Result := ExpandConstant('{param:relaunch|0}') = '1';
end;

{ Whether the program `Exe` still runs: nobody can write to one that does. (Another copy of
  MyNoX, in a folder of its own, holds the mutex too: waiting for that alone took all of 15 s.) }
function StillRuns(Exe: String): Boolean;
begin
  Result := False;
  if CheckForMutexes('MyNoX.Running') then
    try
      TFileStream.Create(Exe, fmOpenReadWrite or fmShareDenyNone).Free;
    except
      Result := True;
    end;
end;

{ The bar from thousandth A to B of its length, and the percent (below 0: none). }
procedure UpdatingDraw(A, B, Percent: Integer);
var
  C: TCanvas;
  L, T, W, H: Integer;
  S: String;
begin
  C := UpdImage.Bitmap.Canvas;
  L := ScaleX(84);
  W := UpdImage.Width - L - ScaleX(24);
  T := ScaleY(78);
  H := ScaleY(6);
  C.Pen.Color := UpdBack;
  C.Brush.Color := UpdBack;
  C.Rectangle(L, ScaleY(44), UpdImage.Width, UpdImage.Height);
  C.Font.Name := 'Segoe UI';
  C.Font.Style := [];
  C.Font.Height := -ScaleY(12);
  C.Font.Color := UpdQuiet;
  C.TextOut(L, ScaleY(48), SetupMessage(msgWizardInstalling));
  if Percent >= 0 then
  begin
    S := IntToStr(Percent) + '%';
    C.Font.Color := UpdText;
    C.TextOut(L + W - C.TextWidth(S), ScaleY(48), S);
  end;
  C.Pen.Color := UpdTrack;
  C.Brush.Color := UpdTrack;
  C.RoundRect(L, T, L + W, T + H, H, H);
  if B > A then
  begin
    C.Pen.Color := UpdBar;
    C.Brush.Color := UpdBar;
    C.RoundRect(L + W * A div 1000, T, L + W * B div 1000, T + H, H, H);
  end;
  UpdImage.Invalidate;
  UpdForm.Update;
end;

procedure UpdatingOpen;
var
  Icon: TBitmapImage;
  Bmp: String;
  C: TCanvas;
  Round: Integer;
begin
  if not (Relaunch and WizardSilent) then
    Exit;
  UpdForm := CreateCustomForm(ScaleX(UpdWidth), ScaleY(UpdHeight), True, True);
  UpdForm.BorderStyle := bsNone;
  UpdForm.ClientWidth := ScaleX(UpdWidth);
  UpdForm.ClientHeight := ScaleY(UpdHeight);
  UpdForm.Caption := '{#AppName}';
  UpdForm.Color := UpdBack;
  UpdForm.Position := poScreenCenter;
  UpdImage := TBitmapImage.Create(UpdForm);
  UpdImage.Parent := UpdForm;
  UpdImage.SetBounds(0, 0, UpdForm.ClientWidth, UpdForm.ClientHeight);
  UpdImage.Bitmap.Width := UpdImage.Width;
  UpdImage.Bitmap.Height := UpdImage.Height;
  C := UpdImage.Bitmap.Canvas;
  C.Pen.Color := UpdBack;
  C.Brush.Color := UpdBack;
  C.Rectangle(0, 0, UpdImage.Width, UpdImage.Height);
  C.Font.Name := 'Segoe UI Semibold';
  C.Font.Height := -ScaleY(16);
  C.Font.Color := UpdText;
  C.TextOut(ScaleX(84), ScaleY(20), '{#AppName} {#AppVersion}');
  Icon := TBitmapImage.Create(UpdForm);
  Icon.Parent := UpdForm;
  Icon.SetBounds(ScaleX(22), ScaleY(32), ScaleX(48), ScaleY(48));
  Icon.Stretch := True;
  Icon.BackColor := UpdBack;
  try
    { The one drawn for this scale, or the nearest above it. }
    if Icon.Width <= 48 then
      Bmp := 'updating-48.bmp'
    else if Icon.Width <= 60 then
      Bmp := 'updating-60.bmp'
    else if Icon.Width <= 72 then
      Bmp := 'updating-72.bmp'
    else
      Bmp := 'updating-96.bmp';
    ExtractTemporaryFile(Bmp);
    Icon.Bitmap.LoadFromFile(ExpandConstant('{tmp}\') + Bmp);
  except
    Log('updating window: no icon: ' + GetExceptionMessage);
  end;
  try
    Round := UpdRound;
    DwmSetWindowAttribute(UpdForm.Handle, UpdCorners, Round, 4);
  except
  end;
  { Off-screen test copies stay off the screens, as MyNoX's own windows do. }
  if GetEnv('MYNOX_OFFSCREEN') = '1' then
  begin
    UpdForm.Position := poDesigned;
    UpdForm.Left := -4000;
    UpdForm.Top := 100;
  end;
  UpdShown := -1;
  UpdForm.Show;
  UpdForm.BringToFront;
  UpdatingDraw(0, 0, -1);
end;

{ A light that runs along the bar while something is waited for: one step, then `Ms`. Its
  messages are answered meanwhile: Windows greys out a window that leaves them for 5 s. }
procedure UpdatingWait(Ms: Integer);
var
  A, B: Integer;
  Msg: TUpdMsg;
begin
  if UpdForm <> nil then
  begin
    UpdStep := (UpdStep + 25) mod 1300;
    A := UpdStep - 300;
    B := UpdStep;
    if A < 0 then
      A := 0;
    if B > 1000 then
      B := 1000;
    UpdatingDraw(A, B, -1);
    while PeekMessage(Msg, UpdForm.Handle, 0, 0, 1) do
      DispatchMessage(Msg);
  end;
  Sleep(Ms);
end;

procedure UpdatingClose;
begin
  if UpdForm <> nil then
  begin
    UpdForm.Free;
    UpdForm := nil;
  end;
end;

procedure InitializeWizard;
begin
  UpdatingOpen;
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
var
  Done: Integer;
begin
  if (UpdForm = nil) or (MaxProgress <= 0) then
    Exit;
  Done := Round(1000.0 * CurProgress / MaxProgress);
  if Done <> UpdShown then
  begin
    UpdShown := Done;
    UpdatingDraw(0, Done, Done div 10);
  end;
end;

{ Installed and MyNoX started again: this window stays until the new one is on screen. }
procedure CurStepChanged(CurStep: TSetupStep);
var
  Waited: Integer;
  Wnd: HWND;
begin
  if (CurStep = ssDone) and (UpdForm <> nil) then
  begin
    Waited := 0;
    while Waited < UpdOpenWithin do
    begin
      Wnd := FindWindowByWindowName('{#AppName} {#AppVersion}');
      if (Wnd <> 0) and IsWindowVisible(Wnd) then
        Break;
      UpdatingWait(30);
      Waited := Waited + 30;
    end;
    UpdatingClose;
  end;
end;

procedure DeinitializeSetup;
begin
  UpdatingClose;
end;
