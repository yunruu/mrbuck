import AppKit
import PDFKit

let page = NSImage(size:NSSize(width:400,height:200))
let pdf = PDFDocument()
let url = URL(fileURLWithPath:"synthetic.pdf")
var box = CGRect(x:0,y:0,width:400,height:200)
let options: [CFString:Any] = [kCGPDFContextUserPassword:"demo", kCGPDFContextOwnerPassword:"synthetic-owner"]
guard let context = CGContext(url as CFURL,mediaBox:&box,options as CFDictionary) else { fatalError() }
context.beginPDFPage(nil)
NSGraphicsContext.current = NSGraphicsContext(cgContext:context,flipped:false)
("MRBUCK SYNTHETIC 123" as NSString).draw(at:NSPoint(x:20,y:100),withAttributes:[.font:NSFont.systemFont(ofSize:16)])
context.endPDFPage()
context.closePDF()
