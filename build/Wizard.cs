using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Markup;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

[assembly: AssemblyVersion("1.6.0.0")]
[assembly: AssemblyProduct("Frame")]
partial class Wizard {
    const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\FrameCinema";
    const string Manifest = ".frame-install";
    static readonly Assembly AssemblyFile = Assembly.GetExecutingAssembly();
    static readonly string Version = AssemblyFile.GetName().Version.ToString(3);
    readonly Window window;
    readonly bool remove;
    readonly string sandbox;
    string target;
    int page;
    bool busy;
    bool desktop;
    bool menu;

    static Stream Resource(string name) { return AssemblyFile.GetManifestResourceStream(name); }
    T Get<T>(string name) where T:class { return (T)window.FindName(name); }
    Button Next { get {return Get<Button>("Next");} }
    string AppPath {get {return Path.Combine(target,"Frame.exe");}}

    [STAThread]
    public static void Main(string[] args) {
        try {
            using(var gate=new Mutex(false,@"Local\FrameCinemaSetup")) {
                if(!gate.WaitOne(2000)) return;
                bool uninstall=Resource("payload")==null;
                if(uninstall && !args.Contains("--continue")) {
                    string temporary=Path.Combine(Path.GetTempPath(),"Frame-"+Guid.NewGuid().ToString("N")+".exe");
                    File.Copy(AssemblyFile.Location,temporary);
                    gate.ReleaseMutex();
                    Process.Start(temporary,"--continue");
                    return;
                }
                var app=new Application();
                var wizard=new Wizard(uninstall,null);
                app.Run(wizard.window);
            }
        } catch(Exception e) {
            MessageBox.Show(e.Message,"Frame",MessageBoxButton.OK,MessageBoxImage.Error);
        }
    }

    Wizard(bool uninstall,string testFolder) {
        remove=uninstall;
        sandbox=testFolder;
        string previous=sandbox==null?(string)Registry.GetValue(@"HKEY_CURRENT_USER\"+Key,"InstallLocation",null):null;
        if(remove && sandbox==null && String.IsNullOrEmpty(previous))
            throw new InvalidOperationException("Установленное приложение не найдено.");
        target=sandbox!=null?Path.Combine(sandbox,"Frame"):previous??Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Frame Cinema");
        using(var stream=Resource("view")) window=(Window)XamlReader.Load(stream);
        var image=new BitmapImage();
        image.BeginInit();
        image.StreamSource=Resource("image");
        image.CacheOption=BitmapCacheOption.OnLoad;
        image.EndInit();
        Get<ImageBrush>("Cover").ImageSource=image;
        Get<TextBlock>("Version").Text="Frame "+Version+"   ·   Windows x64";
        Get<Grid>("Bar").MouseLeftButtonDown+=(s,e)=>{if(e.OriginalSource==s) window.DragMove();};
        Get<Grid>("Side").MouseLeftButtonDown+=(s,e)=>window.DragMove();
        Get<Button>("CloseApp").Click+=(s,e)=>window.Close();
        window.Closing+=(s,e)=>{e.Cancel=busy;};
        Get<Button>("Back").Click+=(s,e)=>Show(0);
        Get<Button>("Browse").Click+=(s,e)=>{
            using(var picker=new Forms.FolderBrowserDialog()){
                picker.Description="Выберите папку для установки Frame";
                if(picker.ShowDialog()!=Forms.DialogResult.OK) return;
                target=Path.Combine(picker.SelectedPath,"Frame Cinema");
                Location();
            }
        };
        Get<Button>("Browse").IsEnabled=previous==null;
        Next.Click+=async(s,e)=>{
            if(busy) return;
            if(page==3) {
                if(!remove && Get<CheckBox>("OpenFrame").IsChecked==true) {
                    try {Process.Start(AppPath);}
                    catch(Exception err){MessageBox.Show(err.Message,"Frame");}
                }
                window.Close();
                return;
            }
            if(page==0 && !remove){Show(1);return;}
            await Run();
        };
        Show(0);
    }

    void Location(){
        Get<TextBlock>("Location").Text=target;
        Get<TextBlock>("Location").ToolTip=target;
        using(var zip=new ZipArchive(Resource("payload"))){
            var mb=(long)Math.Ceiling(zip.Entries.Sum(e=>e.Length)/1048576d);
            Get<TextBlock>("Space").Text="На диске потребуется "+mb+" МБ";
        }
    }

    void Show(int step) {
        page=step;
        bool update=File.Exists(Path.Combine(target,Manifest));
        string verb=update?"Обновить":"Установить";
        string[] labels=remove?new[]{"Удаление","","Очистка","Готово"}:
            new[]{"Начало","Параметры",update?"Обновление":"Установка","Готово"};
        var steps=Get<StackPanel>("Steps");
        steps.Children.Clear();
        for(int i=0;i<labels.Length;i++){
            if(labels[i]=="") continue;
            var row=new StackPanel{Orientation=Orientation.Horizontal,Margin=new Thickness(0,0,0,21)};
            var dot=new Border{Width=17,Height=17,CornerRadius=new CornerRadius(9),
                BorderBrush=i<=page?Brushes.Tomato:Brushes.DimGray,BorderThickness=new Thickness(i==page?5:1)};
            if(i<page) dot.Child=new TextBlock{Text="✓",Foreground=Brushes.Tomato,FontSize=11,HorizontalAlignment=HorizontalAlignment.Center};
            row.Children.Add(dot);
            row.Children.Add(new TextBlock{Text=labels[i],Margin=new Thickness(11,0,0,0),
                FontWeight=FontWeights.SemiBold,Foreground=i==page?Brushes.White:Brushes.DarkGray});
            steps.Children.Add(row);
        }
        Get<Grid>("Welcome").Visibility=page==0?Visibility.Visible:Visibility.Hidden;
        Get<StackPanel>("Options").Visibility=page==1?Visibility.Visible:Visibility.Collapsed;
        Get<StackPanel>("Status").Visibility=page>=2?Visibility.Visible:Visibility.Collapsed;
        Get<Grid>("Track").Visibility=page==2?Visibility.Visible:Visibility.Collapsed;
        Get<Button>("Back").Visibility=page==1?Visibility.Visible:Visibility.Hidden;
        Get<CheckBox>("OpenFrame").Visibility=page==3&&!remove?Visibility.Visible:Visibility.Collapsed;
        Next.Content=page==3?"Завершить":remove?"Удалить Frame":page==0?"Продолжить":verb;
        Get<TextBlock>("Intro").Text=remove?"Удалить Frame?":update?"Обновление Frame":"Установка Frame";
        Get<TextBlock>("Summary").Text=remove?"Профили, история просмотров и загруженные видео сохранятся.":update?
            "Версия "+Version+" сохранит библиотеку, настройки и профили.":"Личный кинотеатр для вас и ваших друзей";
        if(page==1) Location();
        if(page==2) Get<TextBlock>("Heading").Text=remove?"Удаляем Frame":"Устанавливаем Frame";
        if(page==3) {
            Get<TextBlock>("Heading").Text=remove?"Frame удалён":"Frame готов к запуску";
            Get<TextBlock>("Detail").Text=remove?"Ваша библиотека сохранена.":target;
        }
        if(SystemParameters.ClientAreaAnimation)
            Get<Grid>("Body").BeginAnimation(UIElement.OpacityProperty,new DoubleAnimation(0,1,TimeSpan.FromMilliseconds(185)));
    }

    async Task Run(){
        busy=true;
        desktop=Get<CheckBox>("DesktopLink").IsChecked==true;
        menu=Get<CheckBox>("StartLink").IsChecked==true;
        Next.IsEnabled=false;
        Get<Button>("CloseApp").IsEnabled=false;
        Show(2);
        try {
            await Task.Run((Action)Apply);
            Show(3);
        } catch(Exception e) {
            Get<Grid>("Track").Visibility=Visibility.Hidden;
            Get<TextBlock>("Heading").Text="Нужна проверка";
            Get<TextBlock>("Detail").Text=e.Message;
            Next.Content="Повторить";
            if(!remove) Get<Button>("Back").Visibility=Visibility.Visible;
        } finally{
            busy=false;
            Next.IsEnabled=true;
            Get<Button>("CloseApp").IsEnabled=true;
        }
    }

    static string SafePath(string folder,string relative){
        string path=Path.GetFullPath(Path.Combine(folder,relative));
        if(!path.StartsWith(Path.GetFullPath(folder)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Путь выходит за пределы папки приложения.");
        return path;
    }

    static void ClearPackage(string folder){
        string manifest=Path.Combine(folder,Manifest);
        if(!File.Exists(manifest)) return;
        var files=File.ReadAllLines(manifest).Select(f=>SafePath(folder,f)).ToList();
        foreach(string file in files) {
            string parent=Path.GetDirectoryName(file);
            while(parent.Length>=folder.Length){
                if(Directory.Exists(parent)&&(File.GetAttributes(parent)&FileAttributes.ReparsePoint)!=0)
                    throw new IOException("В папке обнаружена ссылка. Проверьте путь установки.");
                parent=Path.GetDirectoryName(parent);
            }
        }
        foreach(string file in files) File.Delete(file);
        foreach(string parent in files.Select(f=>Path.GetDirectoryName(f)).Distinct().OrderByDescending(s=>s.Length)){
            if(parent!=folder && Directory.Exists(parent) && !Directory.EnumerateFileSystemEntries(parent).Any())
                Directory.Delete(parent);
        }
        File.Delete(manifest);
        if(!Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder);
    }

    void Extract(string stage){
        using(var zip=new ZipArchive(Resource("payload"))){
            var entries=zip.Entries.Where(e=>e.Name.Length>0).ToArray();
            long total=entries.Sum(e=>e.Length);
            if(new DriveInfo(Path.GetPathRoot(stage)).AvailableFreeSpace<total)
                throw new IOException("Недостаточно места. Выберите другой диск.");
            File.WriteAllLines(Path.Combine(stage,Manifest),entries.Select(e=>e.FullName));
            long done=0;
            foreach(var entry in entries){
                string file=SafePath(stage,entry.FullName);
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                entry.ExtractToFile(file);
                done+=entry.Length;
                double ratio=(double)done/total;
                window.Dispatcher.Invoke(()=>{
                    Get<Border>("Fill").Width=Get<Grid>("Track").ActualWidth*ratio;
                    Get<TextBlock>("Detail").Text=String.Format("{0:P0}   ·   {1}",ratio,entry.Name);
                });
            }
        }
        if(!File.Exists(Path.Combine(stage,"Frame.exe"))) throw new InvalidDataException("Файлы Frame повреждены.");
    }

    void Shortcut(Environment.SpecialFolder folder,bool enabled){
        string parent=sandbox==null?Environment.GetFolderPath(folder):Path.Combine(sandbox,folder.ToString());
        string file=Path.Combine(parent,"Frame.lnk");
        if(!enabled && !File.Exists(file)) return;
        Directory.CreateDirectory(parent);
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link=shell.CreateShortcut(file);
        if(!enabled){
            if(String.Equals(link.TargetPath,AppPath,StringComparison.OrdinalIgnoreCase)) File.Delete(file);
            return;
        }
        link.TargetPath=AppPath;
        link.WorkingDirectory=target;
        link.IconLocation=AppPath+",0";
        link.Save();
    }

    void Register(){
        Shortcut(Environment.SpecialFolder.DesktopDirectory,!remove&&desktop);
        Shortcut(Environment.SpecialFolder.Programs,!remove&&menu);
        if(sandbox!=null) return;
        if(remove){Registry.CurrentUser.DeleteSubKeyTree(Key,false);return;}
        using(var key=Registry.CurrentUser.CreateSubKey(Key)){
            key.SetValue("DisplayName","Frame");
            key.SetValue("DisplayIcon",AppPath);
            key.SetValue("DisplayVersion",Version);
            key.SetValue("InstallLocation",target);
            key.SetValue("UninstallString","\""+Path.Combine(target,"Uninstall.exe")+"\"");
        }
    }

    void Apply(){
        string parent=Path.GetDirectoryName(target);
        Directory.CreateDirectory(parent);
        bool exists=Directory.Exists(target);
        if(exists && !File.Exists(Path.Combine(target,Manifest)))
            throw new IOException("Папка уже занята. Выберите другой каталог для Frame.");
        if(exists && File.Exists(AppPath)){
            try{using(File.Open(AppPath,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){}}
            catch(IOException){throw new IOException("Закройте Frame и нажмите «Повторить».");}
        }
        if(remove){
            if(!exists) throw new IOException("Установленное приложение не найдено.");
            ClearPackage(target);
            Register();
            return;
        }
        string temp=Path.Combine(parent,"Frame-new-"+Guid.NewGuid().ToString("N"));
        string backup=Path.Combine(parent,"Frame-old-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        try {
            Extract(temp);
            if(exists) Directory.Move(target,backup);
            try {
                Directory.Move(temp,target);
                try {Register();}
                catch {Directory.Move(target,temp);throw;}
            } catch {
                if(exists) Directory.Move(backup,target);
                throw;
            }
            if(exists) ClearPackage(backup);
        } finally {
            if(Directory.Exists(temp)) ClearPackage(temp);
        }
    }
}
