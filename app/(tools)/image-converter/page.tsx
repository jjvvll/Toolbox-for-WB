import type { Metadata } from "next";
import ToolHeader from "@/components/tool-header";
import ImageConverterLoader from "./image-converter-loader";

export const metadata: Metadata = {
  title: "Image Converter",
};

export default function ImageConverterPage() {
  return (
    <>
      <ToolHeader title="Image converter">
        Change images from one format to another, or turn the PDF pages you pick into images. Everything runs in your
        browser; nothing is uploaded.
      </ToolHeader>
      <ImageConverterLoader />
    </>
  );
}
