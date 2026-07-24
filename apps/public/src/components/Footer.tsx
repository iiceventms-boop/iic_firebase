import Image from "next/image";
import Link from "next/link";

export default function Footer() {
  return (
    <footer className="iic-footer" role="contentinfo">
      <div className="iic-footer__inner">
        <div className="iic-footer__brand">
          <Image
            src="/images/vit-seal.png"
            alt="VIT Logo"
            width={48}
            height={48}
            className="iic-footer__logo"
          />
          <div className="iic-footer__brand-text">
            <div className="iic-footer__brand-name">VIT INNOVATIONS</div>
            <div className="iic-footer__copyright">
              Copyright @ VIT | Privacy Policy
            </div>
          </div>
        </div>
        <div className="iic-footer__col">
          <div className="iic-footer__col-title">Policies:</div>
          <a
            href="https://innovations.vit.ac.in/static/docs/VIT-Innovation-Startup-and-Incubation-Policy-2022.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Innovation, Startup and Incubation Policy
          </a>
          <a
            href="https://innovations.vit.ac.in/static/docs/National-Innovation-Startup-Policy-NISP-2019.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            National Innovation and Startup Policy
          </a>
          <div className="iic-footer__text-item">
            Faculty Startup Venture Policy
          </div>
          <div className="iic-footer__text-item">
            Student Startup Venture Policy
          </div>
        </div>
        <div className="iic-footer__col">
          <div className="iic-footer__col-title">Contact:</div>
          <a href="mailto:director.innovation@vit.ac.in">
            <svg
              width={16}
              height={16}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
            director.innovation@vit.ac.in
          </a>
          <a href="mailto:iic@vit.ac.in">
            <svg
              width={16}
              height={16}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
            iic@vit.ac.in
          </a>
        </div>
      </div>
      <div className="iic-footer__bottom">
        Site Developed by Innovations Dept, IIC, VIT Vellore
      </div>
    </footer>
  );
}
