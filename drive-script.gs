function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var folderName = "TabakCatal_Fotograflar";
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    var bytes = Utilities.base64Decode(data.base64);
    var blob = Utilities.newBlob(
      bytes,
      data.mimeType || "image/jpeg",
      data.fileName || ("tabakcatal_" + Date.now() + ".jpg")
    );
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    var url = "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
    return ContentService.createTextOutput(JSON.stringify({ ok: true, url: url }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
