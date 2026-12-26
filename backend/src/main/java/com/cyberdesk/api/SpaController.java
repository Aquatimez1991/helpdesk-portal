package com.cyberdesk.api;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {
    @GetMapping({"/", "/overview", "/tickets", "/tickets/{id}", "/mine", "/handover", "/search", "/activity", "/team", "/settings", "/dashboard", "/access", "/applications", "/tools", "/endpoints", "/contracts", "/services"})
    String index() { return "forward:/index.html"; }
}
