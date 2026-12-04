// A small Windows Forms app with the control types Notepad and Calculator lack, so desktop steps
// are tested on every Windows machine, CI included (desktop-coverage-trials decision 3). It is
// compiled on the spot by tests/45-windows-apps.spec.ts with PowerShell's Add-Type (no SDK needed).
using System;
using System.Drawing;
using System.Windows.Forms;

public class TestApp : Form {
  [STAThread]
  public static void Main() {
    Application.EnableVisualStyles();
    Application.Run(new TestApp());
  }

  Label status;

  public TestApp() {
    Text = "PlayBlocks Test App";
    ClientSize = new Size(640, 480);
    StartPosition = FormStartPosition.CenterScreen;

    var tabs = new TabControl { Dock = DockStyle.Fill, Name = "Tabs" };
    var form = new TabPage("Form") { Name = "FormTab" };
    var lists = new TabPage("Lists") { Name = "ListsTab" };
    tabs.TabPages.Add(form);
    tabs.TabPages.Add(lists);

    var nameLabel = new Label { Text = "Full name", Location = new Point(16, 16), AutoSize = true };
    var name = new TextBox { Name = "FullName", AccessibleName = "Full name", Location = new Point(120, 12), Width = 220 };
    var agree = new CheckBox { Text = "I agree", Location = new Point(16, 48), AutoSize = true };
    var small = new RadioButton { Text = "Small", Location = new Point(16, 80), AutoSize = true, Checked = true };
    var large = new RadioButton { Text = "Large", Location = new Point(100, 80), AutoSize = true };
    var colourLabel = new Label { Text = "Colour", Location = new Point(16, 116), AutoSize = true };
    var colour = new ComboBox { Name = "Colour", AccessibleName = "Colour", Location = new Point(120, 112), Width = 160, DropDownStyle = ComboBoxStyle.DropDownList };
    colour.Items.AddRange(new object[] { "Red", "Green", "Blue" });
    var volume = new TrackBar { Name = "Volume", AccessibleName = "Volume", Location = new Point(16, 148), Width = 200, Minimum = 0, Maximum = 10, Value = 3 };
    var save = new Button { Text = "Save", Location = new Point(16, 200), Width = 90 };
    var ask = new Button { Text = "Delete", Location = new Point(120, 200), Width = 90 };
    // A solid red button for picture operands (paint~) on the desktop.
    var danger = new Button { Text = "Danger", Location = new Point(240, 200), Width = 90, Height = 40, FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(0xD3, 0x2F, 0x2F), ForeColor = Color.White };
    danger.Click += (s, e) => { status.Text = "Danger clicked"; };
    status = new Label { Name = "Status", AccessibleName = "Status", Text = "Ready", Location = new Point(16, 240), AutoSize = true };
    save.Click += (s, e) => {
      status.Text = "Saved " + name.Text + (agree.Checked ? " (agreed)" : "") + " " + (colour.SelectedItem ?? "no colour");
    };
    ask.Click += (s, e) => {
      var r = MessageBox.Show(this, "Delete it?", "Confirm", MessageBoxButtons.OKCancel);
      status.Text = r == DialogResult.OK ? "Deleted" : "Kept";
    };
    form.Controls.AddRange(new Control[] { nameLabel, name, agree, small, large, colourLabel, colour, volume, save, ask, danger, status });

    var left = new ListBox { Name = "Left", AccessibleName = "Left", Location = new Point(16, 16), Size = new Size(160, 140), AllowDrop = true };
    var right = new ListBox { Name = "Right", AccessibleName = "Right", Location = new Point(220, 16), Size = new Size(160, 140), AllowDrop = true };
    left.Items.AddRange(new object[] { "Apple", "Banana", "Cherry" });
    MouseEventHandler start = (s, e) => {
      var box = (ListBox)s;
      int i = box.IndexFromPoint(e.Location);
      if (i >= 0) box.DoDragDrop(box.Items[i], DragDropEffects.Move);
    };
    DragEventHandler over = (s, e) => { e.Effect = DragDropEffects.Move; };
    DragEventHandler drop = (s, e) => {
      var item = (string)e.Data.GetData(typeof(string));
      var to = (ListBox)s;
      var from = to == left ? right : left;
      if (from.Items.Contains(item)) { from.Items.Remove(item); to.Items.Add(item); status.Text = "Moved " + item; }
    };
    foreach (var b in new[] { left, right }) { b.MouseDown += start; b.DragOver += over; b.DragDrop += drop; }
    var tree = new TreeView { Name = "Tree", AccessibleName = "Tree", Location = new Point(16, 180), Size = new Size(200, 120) };
    var fruit = tree.Nodes.Add("Fruit");
    fruit.Nodes.Add("Apple");
    fruit.Nodes.Add("Pear");
    var grid = new DataGridView { Name = "Orders", AccessibleName = "Orders", Location = new Point(240, 180), Size = new Size(360, 120), AllowUserToAddRows = false, ReadOnly = true };
    grid.Columns.Add("Id", "Id");
    grid.Columns.Add("Item", "Item");
    grid.Rows.Add("1", "Tea");
    grid.Rows.Add("2", "Coffee");
    lists.Controls.AddRange(new Control[] { left, right, tree, grid });

    Controls.Add(tabs);
  }
}
